'use client';
import { useRef, useState } from 'react';
import { Link as LinkIcon, Plus, X } from 'lucide-react';
import type { RecipeLocale, RecipeVersion, Source } from '@/lib/contracts';
import { getCitationIds } from '@/lib/citations';
import { useLocale } from './locale-provider';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';

export interface RecipeDraft { title: string; description: string; background: string; body: string; tagsText: string; sources: Source[]; originalLanguage: RecipeLocale | '' }
export function recipeDraft(recipe?: RecipeVersion): RecipeDraft {
  return { title: recipe?.title || '', description: recipe?.description || '', background: recipe?.background || '', body: recipe?.body || '', tagsText: recipe?.tags.join(', ') || '', sources: recipe?.sources.map(source => ({ ...source })) || [], originalLanguage: recipe?.originalLanguage || '' };
}
export function draftContent(draft: RecipeDraft) {
  return { title: draft.title.trim(), description: draft.description.trim(), background: draft.background, body: draft.body,
    tags: [...new Set(draft.tagsText.split(',').map(tag => tag.trim()).filter(Boolean))],
    sources: draft.sources.map(source => ({ ...source, name: source.name.trim(), url: source.url?.trim() || undefined })),
    ...(draft.originalLanguage ? { originalLanguage: draft.originalLanguage } : {}),
  };
}

export function RecipeFields({ draft, onChange, prefix = 'recipe' }: { draft: RecipeDraft; onChange: (draft: RecipeDraft) => void; prefix?: string }) {
  const { t } = useLocale();
  const [error, setError] = useState('');
  const [citationTarget, setCitationTarget] = useState<'body' | 'background'>('body');
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const backgroundRef = useRef<HTMLTextAreaElement>(null);
  const update = (patch: Partial<RecipeDraft>) => onChange({ ...draft, ...patch });
  function updateSource(index: number, patch: Partial<Source>) { update({ sources: draft.sources.map((source, i) => i === index ? { ...source, ...patch } : source) }); }
  function insertCitation(source: Source) {
    const text = draft[citationTarget]; const element = citationTarget === 'body' ? bodyRef.current : backgroundRef.current;
    const start = element?.selectionStart ?? text.length; const end = element?.selectionEnd ?? start;
    const citation = `[${source.name.replace(/[\[\]\\]/g, '') || t('Source')}][${source.id}]`;
    update({ [citationTarget]: text.slice(0, start) + citation + text.slice(end) });
    requestAnimationFrame(() => { element?.focus(); element?.setSelectionRange(start + citation.length, start + citation.length); });
  }
  function removeSource(index: number) {
    if (getCitationIds(`${draft.body}\n\n${draft.background}`).includes(draft.sources[index].id)) { setError(t('Remove this source’s references from the recipe and background before removing the source.')); return; }
    update({ sources: draft.sources.filter((_, i) => i !== index) }); setError('');
  }
  return <>
    <div className="field"><Label htmlFor={`${prefix}-title`}>{t('Recipe name')}</Label><Input id={`${prefix}-title`} value={draft.title} onChange={event => update({ title: event.target.value })} required maxLength={200} autoComplete="off" /></div>
    <div className="field"><Label htmlFor={`${prefix}-language`}>{t('Original language')}</Label><select id={`${prefix}-language`} className="plain-select" value={draft.originalLanguage} onChange={event => update({ originalLanguage: event.target.value as RecipeDraft['originalLanguage'] })}>{!draft.originalLanguage && <option value="">{t('Not specified')}</option>}<option value="en">English</option><option value="es">Español</option><option value="pt-BR">Português (Brasil)</option></select><p className="field-hint">{t('The language this recipe is written in. Changing this label does not translate it.')}</p></div>
    <div className="field"><Label htmlFor={`${prefix}-description`}>{t('Short description (optional)')}</Label><Textarea id={`${prefix}-description`} value={draft.description} onChange={event => update({ description: event.target.value })} rows={2} maxLength={280} /><p className="field-hint">{t('A sentence to help us find it in the book. Up to 280 characters.')}</p></div>
    <div className="field"><Label htmlFor={`${prefix}-body`}>{t('Ingredients & method')}</Label><Textarea ref={bodyRef} id={`${prefix}-body`} value={draft.body} onFocus={() => setCitationTarget('body')} onChange={event => update({ body: event.target.value })} required maxLength={60000} className="editor-body" /><p className="field-hint">{t('Use headings, lists, tables, and simple Markdown. Add source references below.')}</p></div>
    <div className="field"><Label htmlFor={`${prefix}-background`}>{t('Background (optional)')}</Label><Textarea ref={backgroundRef} id={`${prefix}-background`} value={draft.background} onFocus={() => setCitationTarget('background')} onChange={event => update({ background: event.target.value })} rows={5} maxLength={10000} className="editor-background" /><p className="field-hint">{t('Markdown and source references work here too. Up to 10,000 characters.')}</p></div>
    <div className="field"><Label htmlFor={`${prefix}-tags`}>{t('Tags (optional)')}</Label><Input id={`${prefix}-tags`} value={draft.tagsText} onChange={event => update({ tagsText: event.target.value })} /><p className="field-hint">{t('Separate tags with commas.')}</p></div>
    <section aria-labelledby={`${prefix}-sources-heading`}>
      <div className="source-editor-heading"><h3 id={`${prefix}-sources-heading`} className="field-label">{t('Sources & inspiration')}</h3><Button type="button" variant="outline" size="sm" disabled={draft.sources.length >= 20} onClick={() => update({ sources: [...draft.sources, { id: `source-${crypto.randomUUID().slice(0, 8)}`, name: '', contribution: '', url: '', text: '' }] })}><Plus size={14} />{t('Add source')}</Button></div>
      {!draft.sources.length && <p className="field-hint">{t('A website, a family recipe, a book, or a technique you borrowed.')}</p>}
      {draft.sources.map((source, index) => <section key={source.id} className="source-editor" aria-label={t('Source {number}', { number: index + 1 })}>
        <div className="source-editor-heading"><span className="small muted">{t('Source {number}', { number: index + 1 })}</span><div className="flex flex-wrap gap-1"><Button type="button" variant="ghost" size="sm" onClick={() => insertCitation(source)} disabled={!source.name.trim()}><LinkIcon size={13} />{citationTarget === 'background' ? t('Reference in background') : t('Reference in recipe')}</Button><Button type="button" variant="ghost" size="icon-sm" onClick={() => removeSource(index)} aria-label={t('Remove source {number}', { number: index + 1 })}><X size={14} /></Button></div></div>
        <div className="source-fields">
          <div className="field"><Label htmlFor={`${prefix}-source-name-${source.id}`}>{t('Name')}</Label><Input id={`${prefix}-source-name-${source.id}`} value={source.name} onChange={event => updateSource(index, { name: event.target.value })} required maxLength={120} /></div>
          <div className="field"><Label htmlFor={`${prefix}-source-url-${source.id}`}>{t('Link (optional)')}</Label><Input id={`${prefix}-source-url-${source.id}`} type="url" value={source.url || ''} onChange={event => updateSource(index, { url: event.target.value })} maxLength={2000} placeholder="https://…" /></div>
          <div className="field full"><Label htmlFor={`${prefix}-source-contribution-${source.id}`}>{t('What we borrowed')}</Label><Input id={`${prefix}-source-contribution-${source.id}`} value={source.contribution || ''} onChange={event => updateSource(index, { contribution: event.target.value })} maxLength={1000} /></div>
          <details className="full"><summary className="small muted cursor-pointer">{t('Original text or excerpt (optional)')}</summary><div className="field mt-3"><Label htmlFor={`${prefix}-source-text-${source.id}`} className="sr-only">{t('Saved original text for source {number}', { number: index + 1 })}</Label><Textarea id={`${prefix}-source-text-${source.id}`} value={source.text || ''} onChange={event => updateSource(index, { text: event.target.value })} rows={5} maxLength={100000} /></div></details>
        </div>
      </section>)}
    </section>
    {error && <p role="alert" className="error-message">{error}</p>}
  </>;
}
