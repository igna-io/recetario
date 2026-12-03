'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, X, Link as LinkIcon } from 'lucide-react';
import type { RecipeVersion, Source } from '@/lib/contracts';
import { getCitationIds } from '@/lib/citations';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { readResponse, RequestError } from './api';

export function RecipeEditor({ recipe, disabled = false }: { recipe?: RecipeVersion; disabled?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(recipe?.title || '');
  const [description, setDescription] = useState(recipe?.description || '');
  const [background, setBackground] = useState(recipe?.background || '');
  const [body, setBody] = useState(recipe?.body || '## Ingredients\n\n\n## Method\n\n');
  const [tags, setTags] = useState(recipe?.tags.join(', ') || '');
  const [sources, setSources] = useState<Source[]>(recipe?.sources || []);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const request = useRef<{ fingerprint: string; key: string } | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const backgroundRef = useRef<HTMLTextAreaElement>(null);
  const [citationTarget, setCitationTarget] = useState<'body' | 'background'>('body');
  function updateSource(index: number, patch: Partial<Source>) {
    setSources(previous => previous.map((source, i) => i === index ? { ...source, ...patch } : source));
  }
  function insertCitation(source: Source) {
    const text = citationTarget === 'background' ? background : body;
    const element = citationTarget === 'background' ? backgroundRef.current : bodyRef.current;
    const start = element?.selectionStart ?? text.length;
    const end = element?.selectionEnd ?? start;
    const label = source.name.replace(/[\[\]\\]/g, '') || 'Source';
    const citation = `[${label}][${source.id}]`;
    const updated = text.slice(0, start) + citation + text.slice(end);
    if (citationTarget === 'background') setBackground(updated); else setBody(updated);
    requestAnimationFrame(() => { element?.focus(); element?.setSelectionRange(start + citation.length, start + citation.length); });
  }
  function removeSource(index: number) {
    if (getCitationIds(`${body}\n\n${background}`).includes(sources[index].id)) { setError('Remove this source’s references from the recipe and background before removing the source.'); return; }
    setSources(previous => previous.filter((_, i) => i !== index)); setError('');
  }
  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setConflict(false);
    const data = {
      ...(recipe ? { recipeId: recipe.id, expectedVersion: recipe.version } : {}),
      title: title.trim(), description: description.trim(), background, body, tags: Array.from(new Set(tags.split(',').map(tag => tag.trim()).filter(Boolean))),
      sources: sources.map(source => ({ ...source, name: source.name.trim(), url: source.url?.trim() || undefined })),
    };
    const fingerprint = JSON.stringify(data);
    if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, key: crypto.randomUUID() };
    try {
      const saved = await readResponse<{ id: string; version: number }>(await fetch('/api/recipes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, idempotencyKey: request.current.key }) }));
      setOpen(false); router.push(`/recipes/${saved.id}`); router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the recipe. Your draft is still here.');
      setConflict(cause instanceof RequestError && cause.status === 409);
    } finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button variant={recipe ? 'ghost' : 'default'} disabled={disabled}>{!recipe && <Plus size={15} aria-hidden="true" />}{recipe ? 'Edit recipe' : 'Add recipe'}</Button></DialogTrigger>
    <DialogContent className="editor-dialog" onInteractOutside={event => { if (busy) event.preventDefault(); }} onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}>
      <DialogHeader><DialogTitle>{recipe ? 'Make it our own' : 'A new recipe'}</DialogTitle><DialogDescription>{recipe ? 'Save a new version. Earlier recipes and cooking notes stay in the book.' : 'Start with a recipe you love—or one you want to try.'}</DialogDescription></DialogHeader>
      <form className="editor-form" onSubmit={save}>
        <div className="field"><Label htmlFor="recipe-title">Recipe name</Label><Input id="recipe-title" value={title} onChange={event => setTitle(event.target.value)} required maxLength={200} placeholder="Sunday pizza" autoComplete="off" /></div>
        <div className="field"><Label htmlFor="recipe-description">Short description <span className="muted font-normal">(optional)</span></Label><Textarea id="recipe-description" value={description} onChange={event => setDescription(event.target.value)} rows={2} maxLength={280} placeholder="An overnight dough with an airy crust, made for a slow weekend." /><p className="field-hint">A sentence to help us find it in the book. Up to 280 characters.</p></div>
        <div className="field"><Label htmlFor="recipe-body">Ingredients & method</Label><Textarea ref={bodyRef} id="recipe-body" value={body} onFocus={() => setCitationTarget('body')} onChange={event => setBody(event.target.value)} required maxLength={60000} className="editor-body" /><p className="field-hint">Use headings, lists, tables, and simple Markdown. Add source references below.</p></div>
        <div className="field"><Label htmlFor="recipe-background">Background <span className="muted font-normal">(optional)</span></Label><Textarea ref={backgroundRef} id="recipe-background" value={background} onFocus={() => setCitationTarget('background')} onChange={event => setBackground(event.target.value)} rows={5} maxLength={10000} className="editor-background" placeholder="Where this recipe comes from, what inspired it, or how we adapted it." /><p className="field-hint">Markdown and source references work here too. Up to 10,000 characters.</p></div>
        <div className="field"><Label htmlFor="recipe-tags">Tags <span className="muted font-normal">(optional)</span></Label><Input id="recipe-tags" value={tags} onChange={event => setTags(event.target.value)} placeholder="pizza, weekend, to try" /><p className="field-hint">Separate tags with commas.</p></div>
        <section aria-labelledby="editor-sources-heading">
          <div className="source-editor-heading"><h3 id="editor-sources-heading" className="field-label">Sources & inspiration</h3><Button type="button" variant="outline" size="sm" onClick={() => setSources(previous => [...previous, { id: `source-${crypto.randomUUID().slice(0, 8)}`, name: '', contribution: '', url: '', text: '' }])}><Plus size={14} />Add source</Button></div>
          {!sources.length && <p className="field-hint">A website, a family recipe, a book, or a technique you borrowed.</p>}
          {sources.map((source, index) => <section key={source.id} className="source-editor" aria-label={`Source ${index + 1}`}>
            <div className="source-editor-heading"><span className="small muted">Source {index + 1}</span><div className="flex gap-1"><Button type="button" variant="ghost" size="sm" onClick={() => insertCitation(source)} disabled={!source.name.trim()}><LinkIcon size={13} />{citationTarget === 'background' ? 'Reference in background' : 'Reference in recipe'}</Button><Button type="button" variant="ghost" size="icon-sm" onClick={() => removeSource(index)} aria-label={`Remove source ${index + 1}`}><X size={14} /></Button></div></div>
            <div className="source-fields">
              <div className="field"><Label htmlFor={`source-name-${source.id}`}>Name</Label><Input id={`source-name-${source.id}`} value={source.name} onChange={event => updateSource(index, { name: event.target.value })} required placeholder="The Dough Guy" /></div>
              <div className="field"><Label htmlFor={`source-url-${source.id}`}>Link <span className="muted font-normal">(optional)</span></Label><Input id={`source-url-${source.id}`} type="url" value={source.url || ''} onChange={event => updateSource(index, { url: event.target.value })} placeholder="https://…" /></div>
              <div className="field full"><Label htmlFor={`source-contribution-${source.id}`}>What we borrowed</Label><Input id={`source-contribution-${source.id}`} value={source.contribution || ''} onChange={event => updateSource(index, { contribution: event.target.value })} placeholder="Dough proportions and the overnight rest" /></div>
              <details className="full"><summary className="small muted cursor-pointer">Original text or excerpt (optional)</summary><div className="field mt-3"><Label htmlFor={`source-text-${source.id}`} className="sr-only">Saved original text for source {index + 1}</Label><Textarea id={`source-text-${source.id}`} value={source.text || ''} onChange={event => updateSource(index, { text: event.target.value })} rows={5} placeholder="Keep the original instructions here for future reference." /></div></details>
            </div>
          </section>)}
        </section>
        {error && <div className="error-message" role="alert">{error}{conflict && recipe && <p className="mt-2">Your draft has been kept. <a href={`/recipes/${recipe.id}`} target="_blank" rel="noopener noreferrer" className="underline">Open the latest recipe in another tab</a> to compare before editing again.</p>}</div>}
        <div className="editor-footer"><Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Close</Button><Button type="submit" disabled={busy}>{busy ? 'Saving…' : recipe ? 'Save new version' : 'Save recipe'}</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}
