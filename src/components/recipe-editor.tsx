'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import type { RecipeDetail, RecipeFamily, RecipeVersion } from '@/lib/contracts';
import { useLocale } from './locale-provider';
import { RecipeFields, recipeDraft, draftContent, type RecipeDraft } from './recipe-fields';
import { Button } from './ui/button';
import { Checkbox } from './ui/checkbox';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from './ui/dialog';
import { readResponse, RequestError, errorMessage } from './api';

interface EditDraft { recipe: RecipeVersion; draft: RecipeDraft; reviewed: boolean }
export function RecipeEditor({ recipe, family, variationName, variationOf, disabled = false }: { recipe?: RecipeVersion; family?: RecipeFamily | null; variationName?: string | null; variationOf?: RecipeVersion; disabled?: boolean }) {
  const { t, locale } = useLocale(); const router = useRouter();
  const [open, setOpen] = useState(false); const [step, setStep] = useState<'scope' | 'edit'>(recipe ? 'scope' : 'edit');
  const [selected, setSelected] = useState<string[]>(recipe ? [recipe.id] : []);
  const [drafts, setDrafts] = useState<Record<string, EditDraft>>({}); const [active, setActive] = useState(recipe?.id || '');
  const [createdDraft, setCreatedDraft] = useState(() => {
    const initial = recipeDraft(variationOf);
    if (!variationOf) initial.originalLanguage = locale;
    return initial;
  });
  const [newName, setNewName] = useState(''); const [error, setError] = useState(''); const [conflict, setConflict] = useState(false); const [busy, setBusy] = useState(false);
  const request = useRef<{ fingerprint: string; key: string } | null>(null);
  const choices = family?.variations || (recipe ? [{ id: recipe.id, name: variationName || t('Original'), currentVersion: recipe.version }] : []);
  const nameFor = (id: string) => { const item = choices.find(item => item.id === id); return (item && 'translatedName' in item && item.translatedName) || (item?.name === 'Original' ? t('Original') : item?.name) || t('Original'); };
  async function continueToEdit() {
    if (!selected.length) return;
    setBusy(true); setError('');
    try {
      const loaded = await Promise.all(selected.filter(id => !drafts[id]).map(async id => {
        const detail = await readResponse<RecipeDetail>(await fetch(`/api/recipes/${id}`, { cache: 'no-store' }));
        return [id, { recipe: detail.recipe, draft: recipeDraft(detail.recipe), reviewed: false }] as const;
      }));
      setDrafts(previous => ({ ...previous, ...Object.fromEntries(loaded) })); setActive(selected[0]); setStep('edit');
    } catch (cause) { setError(errorMessage(cause, t, 'Could not load the selected variations.')); }
    finally { setBusy(false); }
  }
  async function save(event: React.FormEvent) {
    event.preventDefault(); setError(''); setConflict(false);
    if (recipe) {
      const incomplete = selected.find(id => !drafts[id]?.draft.title.trim() || !drafts[id]?.draft.body.trim() || drafts[id]?.draft.sources.some(source => !source.name.trim()));
      if (incomplete) { setActive(incomplete); setError(t('Add a recipe name, instructions, and a name for every source.')); return; }
    }
    const updates = selected.map(id => ({ ...draftContent(drafts[id].draft), recipeId: id, expectedVersion: drafts[id].recipe.version }));
    const data = recipe ? { ...updates[0], confirmedScope: { recipeIds: selected }, additionalUpdates: updates.slice(1) }
      : { ...draftContent(createdDraft), ...(variationOf ? { variationOf: { recipeId: variationOf.id, version: variationOf.version }, variationName: newName.trim() } : {}) };
    const fingerprint = JSON.stringify(data);
    if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, key: crypto.randomUUID() };
    setBusy(true);
    try {
      const saved = await readResponse<{ id: string; version: number }>(await fetch('/api/recipes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, idempotencyKey: request.current.key }) }));
      setOpen(false); setDrafts({}); request.current = null; router.push(`/recipes/${recipe?.id || saved.id}`); router.refresh();
    } catch (cause) { setError(errorMessage(cause, t, 'Could not save the recipe. Your drafts are still here.')); setConflict(cause instanceof RequestError && cause.status === 409); }
    finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={value => {
    if (busy) return;
    setOpen(value);
    if (value && recipe) setStep('scope');
    if (value && !recipe && !variationOf && !createdDraft.title && !createdDraft.description && !createdDraft.body && !createdDraft.background && !createdDraft.tagsText && !createdDraft.sources.length) {
      setCreatedDraft(previous => ({ ...previous, originalLanguage: locale }));
    }
  }}>
    <DialogTrigger asChild><Button variant={recipe || variationOf ? 'ghost' : 'default'} disabled={disabled}>{!recipe && <Plus size={15} aria-hidden="true" />}{recipe ? t('Edit recipe') : variationOf ? t('Add variation') : t('Add recipe')}</Button></DialogTrigger>
    <DialogContent className="editor-dialog" showCloseButton={!busy} onInteractOutside={event => { if (busy) event.preventDefault(); }} onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}>
      <DialogHeader><DialogTitle>{step === 'scope' ? t('Which variations should change?') : recipe ? t('Edit the selected recipes') : variationOf ? t('A new variation') : t('A new recipe')}</DialogTitle><DialogDescription>{step === 'scope' ? t('Choose every variation this cooking change applies to. Each keeps its own instructions.') : recipe ? t('Edit each original separately. Earlier revisions, notes, and sources stay in the book.') : variationOf ? t('Start from this recipe, then adapt it. Later edits will stay separate.') : t('Start with a recipe you love—or one you want to try.')}</DialogDescription></DialogHeader>
      {step === 'scope' ? <div className="stack"><div className="scope-choices">{choices.map(choice => <label className="scope-choice" key={choice.id}><Checkbox checked={selected.includes(choice.id)} disabled={busy} onCheckedChange={checked => setSelected(previous => checked ? [...previous, choice.id] : previous.filter(id => id !== choice.id))} /><span>{nameFor(choice.id)}<small>{t('Revision {number}', { number: choice.currentVersion })}</small></span></label>)}</div>{error && <p className="error-message" role="alert">{error}</p>}<div className="editor-footer"><Button variant="ghost" disabled={busy} onClick={() => setOpen(false)}>{t('Close')}</Button><Button disabled={busy || !selected.length} onClick={continueToEdit}>{busy ? t('Loading…') : t('Continue')}</Button></div></div> : <form className="editor-form" onSubmit={save}>
        {recipe && <><div className="edit-scope-summary"><span>{t('Applies to: {names}', { names: selected.map(nameFor).join(', ') })}</span><Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setStep('scope')}>{t('Change selection')}</Button></div>{selected.length > 1 && <nav className="draft-tabs" aria-label={t('Selected variations')}>{selected.map(id => <button key={id} type="button" aria-pressed={active === id} onClick={() => setActive(id)}>{nameFor(id)}{drafts[id]?.reviewed && <span aria-label={t('Reviewed')}> ✓</span>}</button>)}</nav>}<p className="field-hint">{t('Editing original: {name}', { name: nameFor(active) })}</p></>}
        {variationOf && <div className="field"><Label htmlFor="variation-name">{t('Variation name')}</Label><Input id="variation-name" value={newName} onChange={event => setNewName(event.target.value)} required maxLength={120} placeholder={t('For example, pressure cooker or high altitude')} /></div>}
        {recipe && drafts[active] ? <RecipeFields key={active} prefix={`edit-${active}`} draft={drafts[active].draft} onChange={draft => setDrafts(previous => ({ ...previous, [active]: { ...previous[active], draft, reviewed: false } }))} /> : !recipe && <RecipeFields draft={createdDraft} onChange={setCreatedDraft} />}
        {recipe && selected.length > 1 && drafts[active] && <label className="scope-choice"><Checkbox checked={drafts[active].reviewed} onCheckedChange={checked => setDrafts(previous => ({ ...previous, [active]: { ...previous[active], reviewed: checked === true } }))} /><span>{t('I reviewed the changes for {name}.', { name: nameFor(active) })}</span></label>}
        {error && <div className="error-message" role="alert">{error}{conflict && <p className="mt-2">{t('Your drafts are kept. Open the latest recipes to compare before trying again.')}{selected.map(id => <a className="conflict-link" href={`/recipes/${id}`} target="_blank" rel="noopener noreferrer" key={id}>{nameFor(id)}</a>)}</p>}</div>}
        {recipe && <p className="field-hint">{t('All selected changes save together. Saved translations will need an update.')}</p>}
        <div className="editor-footer"><Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>{t('Close')}</Button><Button type="submit" disabled={busy || (Boolean(recipe) && selected.length > 1 && selected.some(id => !drafts[id]?.reviewed))}>{busy ? t('Saving…') : recipe ? t('Save changes') : variationOf ? t('Save variation') : t('Save recipe')}</Button></div>
      </form>}
    </DialogContent>
  </Dialog>;
}
