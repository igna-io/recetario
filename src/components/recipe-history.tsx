'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { RecipeHistoryItem, RecipeVersion, RecipeLocale, RecipeTranslation } from '@/lib/contracts';
import { Button } from '@/components/ui/button';
import { RecipeMarkdown } from './recipe-markdown';
import { formatDate, readResponse, errorMessage } from './api';
import { useLocale } from './locale-provider';

export function useRecipeHistory(recipe: RecipeVersion, active: boolean, demo: boolean) {
  const { t } = useLocale();
  const [versions, setVersions] = useState<RecipeHistoryItem[]>(demo ? [{ version: recipe.version, title: recipe.title, authorName: recipe.authorName, createdAt: recipe.createdAt, sourceNames: recipe.sources.map(source => source.name) }] : []);
  const [cursor, setCursor] = useState<number | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const loaded = useRef(demo); const pending = useRef<AbortController | null>(null);
  const load = useCallback(async (nextCursor?: number) => {
    pending.current?.abort(); const controller = new AbortController(); pending.current = controller; setBusy(true); setError('');
    try {
      const data = await readResponse<{ versions: RecipeHistoryItem[]; nextCursor: number | null }>(await fetch(`/api/recipes/${recipe.id}/history${nextCursor === undefined ? '' : `?cursor=${nextCursor}`}`, { cache: 'no-store', signal: controller.signal }));
      if (controller.signal.aborted) return;
      setVersions(previous => nextCursor === undefined ? data.versions : [...previous, ...data.versions.filter(version => !previous.some(item => item.version === version.version))]);
      setCursor(data.nextCursor); loaded.current = true;
    } catch (cause) { if (!controller.signal.aborted) setError(errorMessage(cause, t, 'Could not load history.')); }
    finally { if (pending.current === controller) { pending.current = null; setBusy(false); } }
  }, [recipe.id, t]);
  useEffect(() => {
    if (!active) { setBusy(false); return; }
    if (!loaded.current) void load();
    return () => { pending.current?.abort(); pending.current = null; };
  }, [active, load]);
  return { versions, cursor, busy, error, load };
}

export function RecipeHistory({ recipe, currentVersion, history, onReference, demo = false, contentLocale, translation, active }: {
  recipe: RecipeVersion; currentVersion: number; history: ReturnType<typeof useRecipeHistory>; onReference: (anchor: string) => boolean; demo?: boolean;
  contentLocale: RecipeLocale; translation: RecipeTranslation | null; active: boolean;
}) {
  const { t, locale } = useLocale(); const { versions, cursor, busy, error, load } = history;
  return <div className="recipe-history-panel">
    {recipe.background && <section className="recipe-background"><h3 className="section-label">{t('The story so far')}</h3><RecipeMarkdown body={recipe.background} sources={recipe.sources} onReference={onReference} /></section>}
    <h3 className="section-label">{t('Saved revisions')}</h3><p className="panel-intro">{t('Every revision keeps its original recipe and sources.')}</p>
    <div className="history-list">{versions.map(version => <Link className="history-item" href={demo ? `/demo?recipe=${recipe.id}&locale=${contentLocale}&panel=history` : `/recipes/${recipe.id}?version=${version.version}&locale=${contentLocale}&panel=history`} key={version.version} aria-current={version.version === recipe.version ? 'page' : undefined}>
      <div className="flex items-center justify-between gap-3"><span>{t('Revision {number}', { number: version.version })}</span>{version.version === currentVersion && <span className="tag">{t('Current')}</span>}</div>
      <p>{version.authorName} · {formatDate(version.createdAt, locale)}</p>{version.version === recipe.version && <span className="history-viewing">{t('You’re reading this revision')}</span>}
    </Link>)}</div>
    {error && <div className="error-message" role="alert">{error}<Button variant="ghost" onClick={() => void load()}>{t('Try again')}</Button></div>}
    {busy && <p className="small muted" role="status">{t('Loading history…')}</p>}{!busy && cursor !== null && <Button variant="outline" onClick={() => void load(cursor)}>{t('Earlier revisions')}</Button>}
    {translation && <TranslationHistory key={`${recipe.id}-${recipe.version}-${contentLocale}-${translation.translationRevision}`} recipe={recipe} contentLocale={contentLocale} current={translation} active={active} demo={demo} />}
  </div>;
}

function TranslationHistory({ recipe, contentLocale, current, active, demo }: { recipe: RecipeVersion; contentLocale: RecipeLocale; current: RecipeTranslation; active: boolean; demo: boolean }) {
  const { t, locale } = useLocale(); const [items, setItems] = useState<RecipeTranslation[]>(demo ? [current] : []); const [cursor, setCursor] = useState<number | null>(null);
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const loaded = useRef(demo); const pending = useRef<AbortController | null>(null);
  const load = useCallback(async (next?: number) => {
    pending.current?.abort(); const controller = new AbortController(); pending.current = controller; setBusy(true); setError('');
    try {
      const data = await readResponse<{ translations: RecipeTranslation[]; nextCursor: number | null }>(await fetch(`/api/recipes/${recipe.id}/history?version=${recipe.version}&locale=${contentLocale}${next === undefined ? '' : `&cursor=${next}`}`, { cache: 'no-store', signal: controller.signal }));
      if (controller.signal.aborted) return;
      setItems(previous => next === undefined ? data.translations : [...previous, ...data.translations.filter(item => !previous.some(existing => existing.translationRevision === item.translationRevision))]); setCursor(data.nextCursor); loaded.current = true;
    } catch (cause) { if (!controller.signal.aborted) setError(errorMessage(cause, t, 'Could not load history.')); }
    finally { if (pending.current === controller) { pending.current = null; setBusy(false); } }
  }, [recipe.id, recipe.version, contentLocale, t]);
  useEffect(() => { if (!active) { setBusy(false); return; } if (!loaded.current) void load(); return () => { pending.current?.abort(); pending.current = null; }; }, [active, load]);
  return <section className="translation-history"><h3 className="section-label">{t('Translation revisions')}</h3><p className="field-hint">{t('Corrections to the wording of recipe revision {number}.', { number: recipe.version })}</p>{items.map(item => <Link className="history-item" key={item.translationRevision} href={demo ? `/demo?recipe=${recipe.id}&locale=${contentLocale}&panel=history` : `/recipes/${recipe.id}?version=${recipe.version}&locale=${contentLocale}&translationRevision=${item.translationRevision}&panel=history`} aria-current={current.translationRevision === item.translationRevision ? 'page' : undefined}><span>{t('Translation {number}', { number: item.translationRevision })}</span><p>{item.authorName} · {formatDate(item.createdAt, locale)}</p></Link>)}{error && <p role="alert" className="error-message">{error}<Button onClick={() => void load()} variant="ghost">{t('Try again')}</Button></p>}{busy && <p role="status">{t('Loading history…')}</p>}{cursor !== null && !busy && <Button variant="outline" onClick={() => void load(cursor)}>{t('Earlier revisions')}</Button>}</section>;
}
