'use client';
import { useRef, useState } from 'react';
import type { CookingNote, RecipeVersion } from '@/lib/contracts';
import { getCitationIds } from '@/lib/citations';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { readResponse } from './api';

export function NoteEditor({ recipe, onSaved, disabled, open: controlledOpen, onOpenChange }: { recipe: RecipeVersion; onSaved: (note: CookingNote) => void; disabled?: boolean; open?: boolean; onOpenChange?: (open: boolean) => void }) {
  const [localOpen, setLocalOpen] = useState(false);
  const open = controlledOpen ?? localOpen;
  const setOpen = onOpenChange ?? setLocalOpen;
  const [body, setBody] = useState('');
  const [cookedOn, setCookedOn] = useState('');
  const [usedVersion, setUsedVersion] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<{ fingerprint: string; key: string } | null>(null);
  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    const data = { recipeId: recipe.id, body, recipeVersion: usedVersion ? recipe.version : undefined, cookedOn: cookedOn || undefined, sourceIds: Array.from(new Set([...selected, ...getCitationIds(body)])) };
    const fingerprint = JSON.stringify(data);
    if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, key: crypto.randomUUID() };
    try {
      const note = await readResponse<CookingNote>(await fetch(`/api/recipes/${recipe.id}/notes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, idempotencyKey: request.current.key }) }));
      onSaved(note); setBody(''); setCookedOn(''); setSelected([]); setUsedVersion(false); request.current = null; setOpen(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save the note. Your draft is still here.'); }
    finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={setOpen}>
    {controlledOpen === undefined && <DialogTrigger asChild><Button variant="outline" size="sm" disabled={disabled}>Add note</Button></DialogTrigger>}
    <DialogContent className="editor-dialog max-w-xl!" onCloseAutoFocus={event => { if (controlledOpen !== undefined) { event.preventDefault(); document.getElementById('add-kitchen-note')?.focus({ preventScroll: true }); } }}>
      <DialogHeader><DialogTitle>A note for next time</DialogTitle><DialogDescription>What worked, what changed, or what you want to try.</DialogDescription></DialogHeader>
      <form onSubmit={save} className="editor-form">
        <div className="field"><Label htmlFor="note-body">Cooking note</Label><Textarea id="note-body" value={body} onChange={event => setBody(event.target.value)} rows={6} required placeholder="Less salt next time. The longer rest made a difference…" /></div>
        <div className="field"><Label htmlFor="note-date">Date cooked <span className="muted font-normal">(optional)</span></Label><Input id="note-date" type="date" value={cookedOn} onChange={event => setCookedOn(event.target.value)} /><p className="field-hint">Leave blank for an idea or a general observation.</p></div>
        {recipe.sources.length > 0 && <div className="field"><span className="field-label">Refer to a source</span><div className="source-choices">{recipe.sources.map(source => <div key={source.id} className="source-choice"><Checkbox id={`note-source-${source.id}`} checked={selected.includes(source.id)} onCheckedChange={checked => setSelected(previous => checked ? [...previous, source.id] : previous.filter(id => id !== source.id))} /><Label htmlFor={`note-source-${source.id}`} className="text-[13px] font-normal">{source.name}</Label><Button type="button" variant="ghost" size="xs" onClick={() => { setBody(previous => `${previous}${previous ? ' ' : ''}[${source.name.replace(/[\[\]\\]/g, '')}][${source.id}]`); setSelected(previous => Array.from(new Set([...previous, source.id]))); }}>Insert</Button></div>)}</div></div>}
        <div className="flex items-center gap-3"><Checkbox id="note-version" checked={usedVersion} onCheckedChange={checked => setUsedVersion(checked === true)} /><Label htmlFor="note-version" className="font-normal">I cooked this version (version {recipe.version})</Label></div>
        <p className="field-hint">Leave unchecked if you’re not sure which version you used. Notes won’t change the recipe.</p>
        {error && <p className="error-message" role="alert">{error}</p>}
        <div className="editor-footer"><Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Close</Button><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save note'}</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}
