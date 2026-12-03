'use client';
import { ChevronDown, ExternalLink } from 'lucide-react';
import type { Source } from '@/lib/contracts';

function sourceAddress(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ''); }
  catch { return url; }
}

export function SourceList({ sources, prefix = 'source-', compact = false }: { sources: Source[]; prefix?: string; compact?: boolean }) {
  if (!sources.length) return compact ? null : <p className="panel-empty">No sources saved yet. Add a source when you edit the recipe.</p>;
  return <section className={compact ? 'note-sources' : 'source-list'} aria-label={compact ? 'Note references' : 'Recipe sources'}>
    {sources.map(source => <article key={source.id} id={`${prefix}${source.id}`} className="source-card" tabIndex={-1}>
      <h3 className="source-title">{source.name}</h3>
      {source.url && <a href={source.url} target="_blank" rel="noopener noreferrer" className="source-address">{sourceAddress(source.url)}<ExternalLink size={12} aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span></a>}
      {source.contribution && <p className="source-contribution">{source.contribution}</p>}
      {source.text ? <details className="saved-source" data-source-text>
        <summary>View saved text<ChevronDown size={13} aria-hidden="true" /></summary>
        <div className="source-original">{source.text}</div>
      </details> : <p className="source-text-status">No original text saved.</p>}
    </article>)}
  </section>;
}
