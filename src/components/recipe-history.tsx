'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { RecipeHistoryItem, RecipeVersion } from '@/lib/contracts';
import { Button } from '@/components/ui/button';
import { RecipeMarkdown } from './recipe-markdown';
import { formatDate, readResponse } from './api';

export function useRecipeHistory(recipe: RecipeVersion, active: boolean, demo: boolean) {
  const [versions, setVersions] = useState<RecipeHistoryItem[]>(demo ? [{ version: recipe.version, title: recipe.title, authorName: recipe.authorName, createdAt: recipe.createdAt, sourceNames: recipe.sources.map(source => source.name) }] : []);
  const [cursor, setCursor] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const loaded = useRef(demo);
  const pending = useRef<AbortController | null>(null);
  const load = useCallback(async (nextCursor?: number) => {
    pending.current?.abort();
    const controller = new AbortController(); pending.current = controller;
    setBusy(true); setError('');
    try {
      const data = await readResponse<{ versions: RecipeHistoryItem[]; nextCursor: number | null }>(await fetch(`/api/recipes/${recipe.id}/history${nextCursor === undefined ? '' : `?cursor=${nextCursor}`}`, { cache: 'no-store', signal: controller.signal }));
      if (controller.signal.aborted) return;
      setVersions(previous => nextCursor === undefined ? data.versions : [...previous, ...data.versions.filter(version => !previous.some(item => item.version === version.version))]);
      setCursor(data.nextCursor); loaded.current = true;
    } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load history.'); }
    finally { if (pending.current === controller) { pending.current = null; setBusy(false); } }
  }, [recipe.id]);
  useEffect(() => {
    if (!active) { setBusy(false); return; }
    if (!loaded.current) void load();
    return () => { pending.current?.abort(); pending.current = null; };
  }, [active, load]);
  useEffect(() => () => pending.current?.abort(), []);
  return { versions, cursor, busy, error, load };
}

export function RecipeHistory({ recipe, currentVersion, history, onReference, demo = false }: {
  recipe: RecipeVersion; currentVersion: number; history: ReturnType<typeof useRecipeHistory>; onReference: (anchor: string) => boolean; demo?: boolean;
}) {
  const { versions, cursor, busy, error, load } = history;
  return <div className="recipe-history-panel">
    {recipe.background && <section className="recipe-background"><h3 className="section-label">The story so far</h3><RecipeMarkdown body={recipe.background} sources={recipe.sources} onReference={onReference} /></section>}
    <h3 className="section-label">Saved versions</h3>
    <p className="panel-intro">Every version keeps its original recipe and sources.</p>
    <div className="history-list">{versions.map(version => <Link className="history-item" href={demo ? `/demo?recipe=${recipe.id}&panel=history` : `/recipes/${recipe.id}?version=${version.version}&panel=history`} key={version.version} aria-current={version.version === recipe.version ? 'page' : undefined}>
      <div className="flex items-center justify-between gap-3"><span>Version {version.version}</span>{version.version === currentVersion && <span className="tag">Current</span>}</div>
      <p>{version.authorName} · {formatDate(version.createdAt)}</p>
      {version.version === recipe.version && <span className="history-viewing">You’re reading this version</span>}
    </Link>)}</div>
    {error && <div className="error-message" role="alert">{error}<Button variant="ghost" onClick={() => void load()}>Try again</Button></div>}
    {busy && <p className="small muted" role="status">Loading history…</p>}
    {!busy && cursor !== null && <Button variant="outline" onClick={() => void load(cursor)}>Earlier versions</Button>}
  </div>;
}
