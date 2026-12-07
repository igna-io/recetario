'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { RecipeDetail, RecipeLocale, RecipeTranslation } from '@/lib/contracts';
import { localeNames, locales } from '@/lib/i18n';
import { useLocale } from './locale-provider';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from './ui/dialog';
import { errorMessage, formatDate, readResponse } from './api';

export function RecipeTranslationControls({ detail, contentLocale, showOriginal, onShowOriginal, demo = false }: {
  detail: RecipeDetail; contentLocale: RecipeLocale; showOriginal: boolean; onShowOriginal: (value: boolean) => void; demo?: boolean;
}) {
  const { t, locale } = useLocale(); const router = useRouter();
  const [copyResult, setCopyResult] = useState<{ context: string; prompt?: string } | null>(null);
  const { recipe, translation, translationStatus } = detail;
  const copyContext = `${recipe.id}-${recipe.version}-${contentLocale}-${locale}`;
  const copied = copyResult?.context === copyContext && !copyResult.prompt;
  const copyError = copyResult?.context === copyContext ? copyResult.prompt : undefined;
  const head = detail.availableTranslations.find(item => item.locale === contentLocale);
  const historicalTranslation = Boolean(translation && head && translation.translationRevision !== head.translationRevision);
  const historical = recipe.version !== detail.currentVersion || historicalTranslation;
  async function requestTranslation() {
    const url = new URL(window.location.href); url.searchParams.delete('translationRevision'); url.searchParams.set('version', String(recipe.version)); url.hash = '';
    const prompt = t('Translate recipe revision {version} at {url} into {language} and save the translation through my cookbook connection. Preserve every quantity, technique, citation, and link. Do not change the original recipe, sources, notes, or other variations.', { version: recipe.version, url: url.toString(), language: localeNames[contentLocale] });
    try { await navigator.clipboard.writeText(prompt); setCopyResult({ context: copyContext }); }
    catch { setCopyResult({ context: copyContext, prompt }); }
  }
  return <section className="translation-controls" aria-label={t('Recipe language')}>
    <div className="translation-toolbar"><label htmlFor="recipe-display-language">{t('Read in')}</label><select id="recipe-display-language" className="plain-select" value={contentLocale} onChange={event => { const url = new URL(window.location.href); url.searchParams.set('locale', event.target.value); url.searchParams.delete('translationRevision'); onShowOriginal(false); router.push(`${url.pathname}${url.search}${url.hash}`); }}>{locales.map(language => <option key={language} value={language}>{localeNames[language]}</option>)}</select>
      {translation && <Button size="sm" variant="ghost" onClick={() => onShowOriginal(!showOriginal)}>{showOriginal ? t('View translation') : t('View original')}</Button>}
    </div>
    {translation && !showOriginal ? <p className="field-hint">{t('Translation saved by {name} · {date}', { name: translation.authorName, date: formatDate(translation.createdAt, locale) })}</p>
      : <p className="field-hint">{translationStatus === 'stale' ? t('This translation needs an update. You’re reading the current original.') : translationStatus === 'missing' ? t('No saved translation in this language yet. You’re reading the original.') : recipe.originalLanguage ? t('Original language: {language}', { language: localeNames[recipe.originalLanguage] }) : t('The original language has not been specified.')}</p>}
    {translationStatus !== 'original' && <div className="translation-actions">
      {!historical && <TranslationEditor key={`${recipe.id}-${recipe.version}-${contentLocale}-${translation?.translationRevision || 0}`} recipeId={recipe.id} recipeVersion={recipe.version} contentLocale={contentLocale} translation={translation} expectedRevision={head?.translationRevision || 0} hasVariation={Boolean(detail.family)} disabled={demo} />}
      <Button size="sm" variant="ghost" onClick={requestTranslation}>{copied ? t('Request copied') : t('Copy translation request')}</Button>
    </div>}
    {historicalTranslation && translation && <p className="field-hint" role="status">{t('Reading translation revision {number}.', { number: translation.translationRevision })} <Button variant="ghost" size="sm" onClick={() => { const url = new URL(window.location.href); url.searchParams.delete('translationRevision'); router.push(`${url.pathname}${url.search}${url.hash}`); }}>{t('View latest translation')}</Button></p>}
    {copied && <p role="status" className="field-hint">{t('Paste this request into your connected agent. Nothing has been sent automatically.')}</p>}
    {copyError && <div className="field"><Label htmlFor="translation-request">{t('Copy this request into your connected agent')}</Label><Textarea id="translation-request" value={copyError} readOnly rows={5} onFocus={event => event.target.select()} /></div>}
  </section>;
}

function TranslationEditor({ recipeId, recipeVersion, contentLocale, translation, expectedRevision, hasVariation, disabled }: {
  recipeId: string; recipeVersion: number; contentLocale: RecipeLocale; translation: RecipeTranslation | null; expectedRevision: number; hasVariation: boolean; disabled: boolean;
}) {
  const { t } = useLocale(); const router = useRouter(); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [draft, setDraft] = useState({ title: translation?.title || '', description: translation?.description || '', background: translation?.background || '', body: translation?.body || '' });
  const [variationName, setVariationName] = useState(translation?.variationName || '');
  const request = useRef<{ fingerprint: string; key: string } | null>(null);
  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    const data = { recipeVersion, locale: contentLocale, expectedTranslationRevision: expectedRevision, ...draft, ...(hasVariation ? { variationName } : {}) };
    const fingerprint = JSON.stringify(data); if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, key: crypto.randomUUID() };
    try {
      await readResponse(await fetch(`/api/recipes/${recipeId}/translations`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, idempotencyKey: request.current.key }) }));
      setOpen(false); router.refresh();
    } catch (cause) { setError(errorMessage(cause, t, 'Could not save the translation. Your draft is still here.')); }
    finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}><DialogTrigger asChild><Button variant="ghost" size="sm" disabled={disabled}>{translation ? t('Correct this translation') : t('Add saved translation')}</Button></DialogTrigger><DialogContent className="editor-dialog" showCloseButton={!busy}>
    <DialogHeader><DialogTitle>{t('Translation in {language}', { language: localeNames[contentLocale] })}</DialogTitle><DialogDescription>{t('Correct the wording for this recipe revision only. To change ingredients or cooking instructions, use Edit recipe.')}</DialogDescription></DialogHeader>
    <form onSubmit={save} className="editor-form">
      <p className="field-hint">{t('Recipe revision {number}. Preserve quantities, source IDs, and links.', { number: recipeVersion })}</p>
      {hasVariation && <div className="field"><Label htmlFor="translation-variation-name">{t('Variation name')} <span className="muted font-normal">{t('(optional)')}</span></Label><Input id="translation-variation-name" lang={contentLocale} value={variationName} onChange={event => setVariationName(event.target.value)} maxLength={120} /></div>}
      <div className="field"><Label htmlFor="translation-title">{t('Recipe name')}</Label><Input id="translation-title" lang={contentLocale} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} required maxLength={200} /></div>
      <div className="field"><Label htmlFor="translation-description">{t('Short description (optional)')}</Label><Textarea id="translation-description" lang={contentLocale} value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} maxLength={280} rows={2} /></div>
      <div className="field"><Label htmlFor="translation-body">{t('Ingredients & method')}</Label><Textarea id="translation-body" lang={contentLocale} value={draft.body} onChange={event => setDraft({ ...draft, body: event.target.value })} required maxLength={60000} className="editor-body" /></div>
      <div className="field"><Label htmlFor="translation-background">{t('Background (optional)')}</Label><Textarea id="translation-background" lang={contentLocale} value={draft.background} onChange={event => setDraft({ ...draft, background: event.target.value })} maxLength={10000} rows={5} /></div>
      {error && <p role="alert" className="error-message">{error}</p>}
      <div className="editor-footer"><Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>{t('Close')}</Button><Button type="submit" disabled={busy}>{busy ? t('Saving…') : t('Save translation')}</Button></div>
    </form>
  </DialogContent></Dialog>;
}
