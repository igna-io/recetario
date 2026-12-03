'use client';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { resolveSourceReferences } from '@/lib/citations';
import type { Source } from '@/lib/contracts';

export function RecipeMarkdown({ body, sources = [], prefix = 'source-', className = '', onReference }: { body: string; sources?: Source[]; prefix?: string; className?: string; onReference?: (anchor: string) => boolean }) {
  return <div className={`markdown ${className}`} onClick={event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = (event.target as HTMLElement).closest('a');
    const href = target?.getAttribute('href');
    if (!href?.startsWith('#')) return;
    let anchor: string;
    try { anchor = decodeURIComponent(href.slice(1)); } catch { return; }
    if (onReference?.(anchor)) { event.preventDefault(); return; }
    const element = document.getElementById(anchor);
    const details = element instanceof HTMLDetailsElement ? element : element?.querySelector('details[data-source-text]');
    if (details instanceof HTMLDetailsElement) details.open = true;
  }}>
    <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={{
      img: () => null,
      a: ({ href, children }) => <a href={href} target={href?.startsWith('https://') || href?.startsWith('http://') ? '_blank' : undefined} rel="noopener noreferrer">{children}</a>,
    }}>{resolveSourceReferences(body, sources, prefix)}</ReactMarkdown>
  </div>;
}
