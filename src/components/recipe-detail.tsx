'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog } from 'radix-ui';
import { BookOpen, History, MessageSquare, X } from 'lucide-react';
import type { CookingNote, RecipeDetail as RecipeDetailType } from '@/lib/contracts';
import { mergeCookingNotes, sortCookingNotes } from '@/lib/cooking-notes';
import { Button } from '@/components/ui/button';
import { RecipeEditor } from './recipe-editor';
import { RecipeHistory, useRecipeHistory } from './recipe-history';
import { RecipeMarkdown } from './recipe-markdown';
import { SourceList } from './source-list';
import { NoteEditor } from './note-editor';
import { formatDate, readResponse } from './api';

type Panel = 'notes' | 'sources' | 'history';
const panels = [
  { id: 'notes', label: 'Kitchen notes', shortLabel: 'Notes', icon: MessageSquare },
  { id: 'sources', label: 'Sources & inspiration', shortLabel: 'Sources', icon: BookOpen },
  { id: 'history', label: 'History', shortLabel: 'History', icon: History },
] as const;
const noteAnchorPattern = /^note-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:-source-[a-z][a-z0-9-]*)?$/i;
function isPanel(value: string | null): value is Panel { return value === 'notes' || value === 'sources' || value === 'history'; }

export function RecipeDetailView({ detail, demo = false }: { detail: RecipeDetailType; demo?: boolean }) {
  const { recipe, currentVersion, provenance } = detail;
  const historical = recipe.version !== currentVersion;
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
      if (demo) { setReferenceError('That note is not part of this preview.'); return true; }
      const controller = new AbortController(); pendingReference.current = controller; setReferenceBusy(true);
      void fetch(`/api/recipes/${recipe.id}/notes/${encodeURIComponent(noteId)}`, { cache: 'no-store', signal: controller.signal })
        .then(readResponse<CookingNote>)
        .then(note => { if (!controller.signal.aborted) setNotes(previous => mergeCookingNotes(previous, [note])); })
        .catch(cause => { if (!controller.signal.aborted) setReferenceError(cause instanceof Error ? cause.message : 'Could not open this note.'); })
        .finally(() => { if (!controller.signal.aborted) setReferenceBusy(false); });
    }
    return true;
  }, [demo, recipe.id]);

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
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load more notes.'); }
    finally { setBusy(false); }
  }
  const datedNotes = notes.filter(note => note.cookedOn);
  const undatedNotes = notes.filter(note => !note.cookedOn);
  const panelTitle = panels.find(item => item.id === panel)?.label || 'Recipe companion';
  function renderRail(mobile = false) {
    return <nav className={mobile ? 'recipe-mobile-rail' : 'recipe-rail'} aria-label="Recipe panels">{panels.map(item => <button key={item.id} type="button" className="recipe-rail-button" data-panel={item.id} aria-expanded={panel === item.id} aria-controls="recipe-companion" onClick={event => changePanel(panel === item.id ? null : item.id, event.currentTarget)}><item.icon size={17} strokeWidth={1.5} aria-hidden="true" /><span>{mobile ? item.shortLabel : item.label}</span></button>)}</nav>;
  }
  function renderNote(note: CookingNote) {
    return <article className="journal-note" key={note.id} id={`note-${note.id}`} tabIndex={-1}>
      <div className="journal-note-meta"><strong>{note.authorName}</strong><span>·</span><time dateTime={note.cookedOn || note.createdAt}>{note.cookedOn ? `Cooked ${formatDate(note.cookedOn)}` : `Added ${formatDate(note.createdAt)}`}</time>{note.recipeVersion && <><span>·</span><span>Version {note.recipeVersion}</span></>}</div>
      {note.cookedOn && <p className="note-recorded-date">Added <time dateTime={note.createdAt}>{formatDate(note.createdAt)}</time></p>}
      <RecipeMarkdown body={note.body} sources={note.sources} prefix={`note-${note.id}-source-`} onReference={openReference} />
      <SourceList sources={note.sources} prefix={`note-${note.id}-source-`} compact />
    </article>;
  }
  const companion = <>
    <div className="companion-heading"><Dialog.Title asChild><h2 ref={panelHeading} tabIndex={-1} className="section-title">{panelTitle}</h2></Dialog.Title><Button variant="ghost" size="icon-sm" onClick={() => changePanel(null)} aria-label={`Close ${panelTitle.toLowerCase()}`}><X size={17} /></Button></div>
    <nav className="companion-mobile-nav" aria-label="Recipe panels">{panels.map(item => <button type="button" key={item.id} aria-pressed={panel === item.id} onClick={() => changePanel(item.id)}>{item.shortLabel}</button>)}</nav>
    <div className="companion-scroll" ref={panelScroll}>
      {referenceBusy && <p className="small muted" role="status">Opening note…</p>}
      {referenceError && <p className="error-message" role="alert">{referenceError}</p>}
      <section hidden={panel !== 'notes'} aria-label="Kitchen notes">
        <div className="journal-heading"><p className="panel-intro">What worked, what changed, what’s next.</p><Button id="add-kitchen-note" variant="outline" size="sm" disabled={demo || historical} onClick={() => setNoteEditorOpen(true)}>Add note</Button></div>
        {!notes.length && <p className="panel-empty">The first attempt is part of the recipe. Leave a note when you cook it.</p>}
        {datedNotes.map(renderNote)}
        {error && <p className="error-message" role="alert">{error}</p>}
        {cursor !== null && <Button variant="outline" className="notes-load-more" disabled={busy} onClick={loadNotes}>{busy ? 'Loading…' : 'Earlier notes'}</Button>}
        {undatedNotes.length > 0 && <section className="undated-notes" aria-labelledby="undated-notes-heading"><h3 id="undated-notes-heading" className="section-label">Ideas & undated notes</h3>{undatedNotes.map(renderNote)}</section>}
      </section>
      <section hidden={panel !== 'sources'} aria-label="Sources and inspiration"><SourceList sources={recipe.sources} /></section>
      <section hidden={panel !== 'history'} aria-label="Recipe history"><RecipeHistory recipe={recipe} currentVersion={currentVersion} history={history} onReference={openReference} demo={demo} /></section>
    </div>
  </>;
  return <main id="main" className={`recipe-shell recipe-workspace ${panel ? 'has-companion' : ''}`}>
    <div className="recipe-topline"><Link href={demo ? '/demo' : '/'} className="quiet-link">All recipes</Link><div className="recipe-topline-actions">{!historical && <RecipeEditor key={recipe.version} recipe={recipe} disabled={demo} />}</div></div>
    {historical && <div className="history-banner"><span>You’re reading version {recipe.version}, saved {formatDate(recipe.createdAt)} by {recipe.authorName}.</span><Link href={`/recipes/${recipe.id}`} className="underline">View current recipe</Link></div>}
    <div className="recipe-layout">
      <div className="recipe-main">
        <header className="recipe-header"><p className="eyebrow">From our kitchen</p><h1 className="page-title">{recipe.title}</h1>{recipe.description && <p className="recipe-description">{recipe.description}</p>}
          <div className="recipe-provenance"><span>Added by {provenance.createdByName} · <time dateTime={provenance.createdAt}>{formatDate(provenance.createdAt)}</time></span>{currentVersion > 1 && <span>Updated by {provenance.updatedByName} · <time dateTime={provenance.updatedAt}>{formatDate(provenance.updatedAt)}</time></span>}</div>
          {recipe.tags.length > 0 && <div className="tag-list recipe-tags">{recipe.tags.map(tag => <Link href={`${demo ? '/demo' : '/'}?tag=${encodeURIComponent(tag)}`} className="tag" key={tag}>{tag}</Link>)}</div>}
        </header>
        {renderRail(true)}
        <RecipeMarkdown body={recipe.body} sources={recipe.sources} className="recipe-body" onReference={openReference} />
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
