import { z } from 'zod';
import { validateCitations } from './citations';

export const sourceIdSchema = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/, 'Use a lowercase source ID such as grandma or serious-eats.');
export const sourceSchema = z.strictObject({
  id: sourceIdSchema,
  name: z.string().trim().min(1).max(120),
  url: z.url().max(2000).refine(value => /^https?:\/\//i.test(value), 'Source links must use http or https.').optional(),
  contribution: z.string().max(1000).optional(),
  text: z.string().max(100000).optional(),
});
const sources = z.array(sourceSchema).max(20).refine(items => new Set(items.map(item => item.id)).size === items.length, 'Source IDs must be unique.');
const sourceIds = z.array(sourceIdSchema).max(20).refine(ids => new Set(ids).size === ids.length, 'Source IDs must be unique.');
const cursor = z.number().int().min(0).max(1000000).optional();
const uuid = z.uuid();
const version = z.number().int().positive();
const key = z.string().min(8).max(200);
export const recipeLocaleSchema = z.enum(['en', 'es', 'pt-BR']);
export const searchSchema = z.strictObject({ query: z.string().trim().max(200).optional(), tag: z.string().trim().max(40).optional(), cursor, locale: recipeLocaleSchema.optional(), groupByDish: z.boolean().optional() });
export const getRecipeSchema = z.strictObject({ recipeId: uuid, version: version.optional(), notesCursor: cursor, sourceIds: sourceIds.optional(), locale: recipeLocaleSchema.optional(), translationRevision: version.optional() }).superRefine((input, ctx) => {
  if (input.translationRevision !== undefined && input.locale === undefined) ctx.addIssue({ code: 'custom', path: ['locale'], message: 'Choose a locale when requesting a translation revision.' });
});
export const getCookingNoteSchema = z.strictObject({ recipeId: uuid, noteId: uuid });
const writeContent = {
  title: z.string().trim().min(1).max(200), body: z.string().min(1).max(60000),
  description: z.string().trim().max(280).optional(), background: z.string().max(10000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).transform(tags => [...new Set(tags.map(tag => tag.toLowerCase()))]),
  sources, originalLanguage: recipeLocaleSchema.optional(), variationName: z.string().trim().min(1).max(120).optional(),
};
export const saveRecipeSchema = z.strictObject({
  ...writeContent,
  recipeId: uuid.optional(), expectedVersion: version.optional(), idempotencyKey: key,
  variationOf: z.strictObject({ recipeId: uuid, version }).optional(),
  confirmedScope: z.strictObject({ recipeIds: z.array(uuid).min(1).max(20).refine(ids => new Set(ids).size === ids.length, 'Selected variations must be unique.') }).optional(),
  additionalUpdates: z.array(z.strictObject({ ...writeContent, recipeId: uuid, expectedVersion: version })).max(19).optional(),
}).superRefine((input, ctx) => {
  if (!!input.recipeId !== (input.expectedVersion !== undefined)) ctx.addIssue({ code: 'custom', path: ['expectedVersion'], message: 'Edits require recipeId and expectedVersion together; new recipes omit both.' });
  if (input.variationOf && (input.recipeId || !input.variationName)) ctx.addIssue({ code: 'custom', path: ['variationOf'], message: 'Create a named variation from an exact recipe version; omit recipeId and expectedVersion.' });
  if (!input.recipeId && input.variationName && !input.variationOf) ctx.addIssue({ code: 'custom', path: ['variationName'], message: 'A new named variation requires variationOf.' });
  if (!input.recipeId && (input.confirmedScope || input.additionalUpdates)) ctx.addIssue({ code: 'custom', path: ['confirmedScope'], message: 'Confirmed scope and additional updates apply only to existing recipes.' });
  if (input.additionalUpdates && !input.confirmedScope) ctx.addIssue({ code: 'custom', path: ['confirmedScope'], message: 'Confirm the selected variations before submitting additional updates.' });
  const updates = [input, ...(input.additionalUpdates ?? [])];
  const ids = updates.map(update => update.recipeId);
  if (input.confirmedScope && (new Set(ids).size !== ids.length || ids.length !== input.confirmedScope.recipeIds.length || ids.some(id => !id || !input.confirmedScope!.recipeIds.includes(id)))) ctx.addIssue({ code: 'custom', path: ['confirmedScope'], message: 'Confirmed scope must exactly match the independently submitted recipe updates.' });
  updates.forEach((update, index) => {
    const path = index === 0 ? [] : ['additionalUpdates', index - 1];
    for (const message of validateCitations(update.body, update.sources)) ctx.addIssue({ code: 'custom', path: [...path, 'body'], message });
    if (update.background !== undefined) for (const message of validateCitations(update.background, update.sources)) ctx.addIssue({ code: 'custom', path: [...path, 'background'], message });
  });
  if (JSON.stringify(input).length > 1000000) ctx.addIssue({ code: 'custom', path: ['sources'], message: 'Keep the complete recipe under 1 MB.' });
});
export const saveRecipeTranslationSchema = z.strictObject({
  recipeId: uuid, recipeVersion: version, locale: recipeLocaleSchema, expectedTranslationRevision: z.number().int().min(0),
  title: z.string().trim().min(1).max(200), description: z.string().trim().max(280), background: z.string().max(10000), body: z.string().min(1).max(60000), idempotencyKey: key,
  variationName: z.string().trim().max(120).optional(),
});
export const addNoteSchema = z.strictObject({
  recipeId: uuid, body: z.string().trim().min(1).max(10000), cookedOn: z.iso.date().optional(),
  recipeVersion: version.optional(), sourceIds: sourceIds.optional(), idempotencyKey: key,
});
export const historySchema = z.strictObject({ recipeId: uuid, cursor, translationFor: z.strictObject({ version, locale: recipeLocaleSchema }).optional() });
