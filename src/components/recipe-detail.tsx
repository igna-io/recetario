'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog } from 'radix-ui';
import { BookOpen, History, MessageSquare, X } from 'lucide-react';
import type { CookingNote, RecipeDetail as RecipeDetailType, RecipeLocale } from '@/lib/contracts';
import { mergeCookingNotes, sortCookingNotes } from '@/lib/cooking-notes';
import { Button } from '@/components/ui/button';
import { RecipeEditor } from './recipe-editor';
import { RecipeHistory, useRecipeHistory } from './recipe-history';
import { RecipeMarkdown } from './recipe-markdown';
import { SourceList } from './source-list';
import { NoteEditor } from './note-editor';
import { formatDate, readResponse, errorMessage } from './api';
import { useLocale } from './locale-provider';
import { RecipeTranslationControls } from './recipe-translation';

type Panel = 'notes' | 'sources' | 'history';
const panels = [
  { id: 'notes', label: 'Kitchen notes', shortLabel: 'Notes', icon: MessageSquare },
  { id: 'sources', label: 'Sources & inspiration', shortLabel: 'Sources', icon: BookOpen },
  { id: 'history', label: 'Edit history', shortLabel: 'History', icon: History },
] as const;
const noteAnchorPattern = /^note-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:-source-[a-z][a-z0-9-]*)?$/i;
function isPanel(value: string | null): value is Panel { return value === 'notes' || value === 'sources' || value === 'history'; }

export function RecipeDetailView({ detail, contentLocale = 'en', demo = false }: { detail: RecipeDetailType; contentLocale?: RecipeLocale; demo?: boolean }) {
  const { t, locale } = useLocale();
  const date = (value: string) => formatDate(value, locale);
  const [originalForLocale, setOriginalForLocale] = useState<RecipeLocale | null>(null);
  const showOriginal = originalForLocale === contentLocale;
  const setShowOriginal = (value: boolean) => setOriginalForLocale(value ? contentLocale : null);
  const { recipe, currentVersion, provenance } = detail;
  const historical = recipe.version !== currentVersion;
  const translated = !showOriginal && detail.translationStatus === 'available' ? detail.translation : null;
  const displayRecipe = translated ? { ...recipe, title: translated.title, description: translated.description, background: translated.background, body: translated.body } : recipe;
  const contentLanguage = translated?.locale || recipe.originalLanguage || undefined;
  const [notes, setNotes] = useState(() => sortCookingNotes(detail.notes));
  const [cursor, setCursor] = useState(detail.nextNotesCursor);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [wide, setWide] = useState(false);
  const [targetAnchor, setTargetAnchor] = useState('');
  const [referenceBusy, setReferenceBusy] = useState(false);
  const [referenceError, setReferenceError] = useState('');
  const [noteEditorOpen, setNoteEditorOpen] = useState(false);
  const notesRef = useRef(notes); notesRef.current = notes;
  const pendingReference = useRef<AbortController | null>(null);
  const panelScroll = useRef<HTMLDivElement>(null);
  const panelHeading = useRef<HTMLHeadingElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const lastPanel = useRef<Panel>('notes'); if (panel) lastPanel.current = panel;
  const history = useRecipeHistory(recipe, panel === 'history', demo);

  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const update = () => setWide(query.matches); update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  useEffect(() => () => pendingReference.current?.abort(), []);

  const openReference = useCallback((anchor: string, updateUrl = true) => {
    const source = anchor.startsWith('source-');
    const existing = notesRef.current.find(note => anchor === `note-${note.id}` || anchor.startsWith(`note-${note.id}-source-`));
    const noteId = existing?.id || anchor.match(noteAnchorPattern)?.[1];
    if (!source && !noteId) return false;
    pendingReference.current?.abort();
    setReferenceError(''); setReferenceBusy(false);
    if (document.activeElement instanceof HTMLElement && !document.activeElement.closest('#recipe-companion')) returnFocus.current = document.activeElement;
    setPanel(source ? 'sources' : 'notes'); setTargetAnchor(anchor);
    if (updateUrl) {
      const url = new URL(window.location.href); url.hash = anchor; url.searchParams.delete('panel'); url.searchParams.delete('note');
      window.history.pushState(null, '', url);
    }
    if (noteId && !existing) {
      if (demo) { setReferenceError(t('That note is not part of this preview.')); return true; }
      const controller = new AbortController(); pendingReference.current = controller; setReferenceBusy(true);
      void fetch(`/api/recipes/${recipe.id}/notes/${encodeURIComponent(noteId)}`, { cache: 'no-store', signal: controller.signal })
        .then(readResponse<CookingNote>)
        .then(note => { if (!controller.signal.aborted) setNotes(previous => mergeCookingNotes(previous, [note])); })
        .catch(cause => { if (!controller.signal.aborted) setReferenceError(errorMessage(cause, t, 'Could not open this note.')); })
        .finally(() => { if (!controller.signal.aborted) setReferenceBusy(false); });
    }
    return true;
  }, [demo, recipe.id, t]);

  useEffect(() => {
    function readLocation() {
      const url = new URL(window.location.href);
      let anchor = ''; try { anchor = decodeURIComponent(url.hash.slice(1)); } catch { /* Ignore malformed links. */ }
      if (anchor && openReference(anchor, false)) return;
      const noteId = url.searchParams.get('note');
      if (noteId && openReference(`note-${noteId}`, false)) return;
      const requested = url.searchParams.get('panel');
      setTargetAnchor(''); setPanel(isPanel(requested) ? requested : null);
    }
    readLocation();
    window.addEventListener('hashchange', readLocation); window.addEventListener('popstate', readLocation);
    return () => { window.removeEventListener('hashchange', readLocation); window.removeEventListener('popstate', readLocation); };
  }, [openReference]);

  useEffect(() => {
    if (!panel) return;
    const frame = requestAnimationFrame(() => {
      const target = targetAnchor ? document.getElementById(targetAnchor) : null;
      if (target && panelScroll.current?.contains(target)) {
        const savedText = target.querySelector('details[data-source-text]');
        if (savedText instanceof HTMLDetailsElement && targetAnchor.includes('-source-')) savedText.open = true;
        if (savedText instanceof HTMLDetailsElement && targetAnchor.startsWith('source-')) savedText.open = true;
        const scroller = panelScroll.current;
        scroller.scrollTop += target.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 16;
        target.focus({ preventScroll: true });
      } else if (!targetAnchor || !referenceBusy) {
        if (!targetAnchor && panelScroll.current) panelScroll.current.scrollTop = 0;
        panelHeading.current?.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [panel, targetAnchor, wide, referenceBusy]);

  function restoreFocus() {
    const origin = returnFocus.current;
    const target = origin?.isConnected && origin !== document.body && !origin.closest('#recipe-companion') && origin.getClientRects().length
      ? origin : [...document.querySelectorAll<HTMLElement>(`.recipe-rail-button[data-panel="${lastPanel.current}"]`)].find(button => button.getClientRects().length);
    target?.focus({ preventScroll: true });
  }
  function changePanel(next: Panel | null, origin?: HTMLElement) {
    pendingReference.current?.abort(); setReferenceBusy(false); setReferenceError(''); setTargetAnchor('');
    if (origin) returnFocus.current = origin;
    setPanel(next);
    const url = new URL(window.location.href); url.hash = ''; url.searchParams.delete('note');
    if (next) url.searchParams.set('panel', next); else url.searchParams.delete('panel');
    window.history.replaceState(null, '', url);
    if (!next) restoreFocus();
  }
  async function loadNotes() {
    if (cursor === null) return;
    setBusy(true); setError('');
    try {
      const data = await readResponse<RecipeDetailType>(await fetch(`/api/recipes/${recipe.id}?version=${recipe.version}&notesCursor=${cursor}`, { cache: 'no-store' }));
      setNotes(previous => mergeCookingNotes(previous, data.notes)); setCursor(data.nextNotesCursor);
    } catch (cause) { setError(errorMessage(cause, t, 'Could not load more notes.')); }
    finally { setBusy(false); }
  }
  const datedNotes = notes.filter(note => note.cookedOn);
  const undatedNotes = notes.filter(note => !note.cookedOn);
  const panelTitle = t(panels.find(item => item.id === panel)?.label || 'Recipe companion');
  function renderRail(mobile = false) {
    return <nav className={mobile ? 'recipe-mobile-rail' : 'recipe-rail'} aria-label={t('Recipe panels')}>{panels.map(item => <button key={item.id} type="button" className="recipe-rail-button" data-panel={item.id} aria-expanded={panel === item.id} aria-controls="recipe-companion" onClick={event => changePanel(panel === item.id ? null : item.id, event.currentTarget)}><item.icon size={17} strokeWidth={1.5} aria-hidden="true" /><span>{t(mobile ? item.shortLabel : item.label)}</span></button>)}</nav>;
  }
  function renderNote(note: CookingNote) {
    return <article className="journal-note" key={note.id} id={`note-${note.id}`} tabIndex={-1}>
      <div className="journal-note-meta"><strong>{note.authorName}</strong><span>·</span><time dateTime={note.cookedOn || note.createdAt}>{note.cookedOn ? t('Cooked {date}', { date: date(note.cookedOn) }) : t('Added {date}', { date: date(note.createdAt) })}</time>{note.recipeVersion && <><span>·</span><span>{t('Revision {number}', { number: note.recipeVersion })}</span></>}</div>
      {note.cookedOn && <p className="note-recorded-date">{t('Added')} <time dateTime={note.createdAt}>{date(note.createdAt)}</time></p>}
      <RecipeMarkdown body={note.body} sources={note.sources} prefix={`note-${note.id}-source-`} onReference={openReference} />
      <SourceList sources={note.sources} prefix={`note-${note.id}-source-`} compact />
    </article>;
  }
  const companion = <>
    <div className="companion-heading"><Dialog.Title asChild><h2 ref={panelHeading} tabIndex={-1} className="section-title">{panelTitle}</h2></Dialog.Title><Button variant="ghost" size="icon-sm" onClick={() => changePanel(null)} aria-label={t('Close {panel}', { panel: panelTitle })}><X size={17} /></Button></div>
    <nav className="companion-mobile-nav" aria-label={t('Recipe panels')}>{panels.map(item => <button type="button" key={item.id} aria-pressed={panel === item.id} onClick={() => changePanel(item.id)}>{t(item.shortLabel)}</button>)}</nav>
    <div className="companion-scroll" ref={panelScroll}>
      {referenceBusy && <p className="small muted" role="status">{t('Opening note…')}</p>}
      {referenceError && <p className="error-message" role="alert">{referenceError}</p>}
      <section hidden={panel !== 'notes'} aria-label={t('Kitchen notes')}>
        <div className="journal-heading"><p className="panel-intro">{t('What worked, what changed, what’s next.')}</p><Button id="add-kitchen-note" variant="outline" size="sm" disabled={demo || historical} onClick={() => setNoteEditorOpen(true)}>{t('Add note')}</Button></div>
        {!notes.length && <p className="panel-empty">{t('The first attempt is part of the recipe. Leave a note when you cook it.')}</p>}
        {datedNotes.map(renderNote)}
        {error && <p className="error-message" role="alert">{error}</p>}
        {cursor !== null && <Button variant="outline" className="notes-load-more" disabled={busy} onClick={loadNotes}>{busy ? t('Loading…') : t('Earlier notes')}</Button>}
        {undatedNotes.length > 0 && <section className="undated-notes" aria-labelledby="undated-notes-heading"><h3 id="undated-notes-heading" className="section-label">{t('Ideas & undated notes')}</h3>{undatedNotes.map(renderNote)}</section>}
      </section>
      <section hidden={panel !== 'sources'} aria-label={t('Sources & inspiration')}><SourceList sources={recipe.sources} /></section>
      <section hidden={panel !== 'history'} aria-label={t('Edit history')}><RecipeHistory recipe={displayRecipe} currentVersion={currentVersion} history={history} onReference={openReference} demo={demo} contentLocale={contentLocale} translation={detail.translation} active={panel === 'history'} /></section>
    </div>
  </>;
  return <main id="main" className={`recipe-shell recipe-workspace ${panel ? 'has-companion' : ''}`}>
    <div className="recipe-topline"><Link href={demo ? '/demo' : '/'} className="quiet-link">{t('All recipes')}</Link><div className="recipe-topline-actions">{!historical && <><RecipeEditor key={recipe.version} recipe={recipe} family={detail.family} variationName={detail.variationName} disabled={demo} /><RecipeEditor variationOf={recipe} disabled={demo} /></>}</div></div>
    {historical && <div className="history-banner"><span>{t('Reading {name}, revision {number}, saved {date} by {author}.', { name: detail.variationName || t('Original'), number: recipe.version, date: date(recipe.createdAt), author: recipe.authorName })}</span><Link href={`/recipes/${recipe.id}?locale=${contentLocale}`} className="underline">{t('View current recipe')}</Link></div>}
    <div className="recipe-layout">
      <div className="recipe-main">
        <header className="recipe-header"><p className="eyebrow">{t('From our kitchen')}</p><h1 className="page-title" lang={contentLanguage}>{displayRecipe.title}</h1>{displayRecipe.description && <p className="recipe-description" lang={contentLanguage}>{displayRecipe.description}</p>}
          <div className="recipe-provenance"><span>{t('Added by {name}', { name: provenance.createdByName })} · <time dateTime={provenance.createdAt}>{date(provenance.createdAt)}</time></span>{currentVersion > 1 && <span>{t('Updated by {name}', { name: provenance.updatedByName })} · <time dateTime={provenance.updatedAt}>{date(provenance.updatedAt)}</time></span>}</div>
          {recipe.tags.length > 0 && <div className="tag-list recipe-tags">{recipe.tags.map(tag => <Link href={`${demo ? '/demo' : '/'}?tag=${encodeURIComponent(tag)}`} className="tag" key={tag}>{tag}</Link>)}</div>}
          {detail.family && <nav className="variation-links" aria-label={t('Recipe variations')}>{detail.family.variations.map(variation => <Link key={variation.id} aria-current={variation.id === recipe.id ? 'page' : undefined} href={demo ? `/demo?recipe=${variation.id}&locale=${contentLocale}` : `/recipes/${variation.id}?locale=${contentLocale}`}>{variation.translatedName || (variation.name === 'Original' ? t('Original') : variation.name)}</Link>)}</nav>}
          {detail.derivedFrom && <p className="field-hint">{t('Adapted from')} <Link href={demo ? `/demo?recipe=${detail.derivedFrom.recipeId}&locale=${contentLocale}` : `/recipes/${detail.derivedFrom.recipeId}?version=${detail.derivedFrom.version}&locale=${contentLocale}`}>{t('an earlier recipe, revision {number}', { number: detail.derivedFrom.version })}</Link></p>}
          <RecipeTranslationControls detail={detail} contentLocale={contentLocale} showOriginal={showOriginal} onShowOriginal={setShowOriginal} demo={demo} />
        </header>
        {renderRail(true)}
        <div lang={contentLanguage}><RecipeMarkdown body={displayRecipe.body} sources={recipe.sources} className="recipe-body" onReference={openReference} /></div>
      </div>
      {renderRail()}
      <Dialog.Root open={panel !== null} modal={!wide} onOpenChange={open => { if (!open) changePanel(null); }}>
        {!wide && panel && <Dialog.Overlay className="companion-overlay" />}
        <Dialog.Content forceMount={wide ? true : undefined} hidden={!panel} id="recipe-companion" className="recipe-companion" role={wide ? 'region' : 'dialog'} aria-modal={wide ? undefined : true} aria-describedby={undefined}
          onOpenAutoFocus={event => { event.preventDefault(); panelHeading.current?.focus({ preventScroll: true }); }}
          onCloseAutoFocus={event => { event.preventDefault(); restoreFocus(); }}
          onInteractOutside={event => { if (wide || noteEditorOpen) event.preventDefault(); }}>
          {companion}
        </Dialog.Content>
      </Dialog.Root>
    </div>
    <NoteEditor recipe={recipe} disabled={demo || historical} open={noteEditorOpen} onOpenChange={setNoteEditorOpen} onSaved={note => setNotes(previous => mergeCookingNotes(previous, [note]))} />
  </main>;
}
