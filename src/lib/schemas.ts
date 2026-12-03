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
export const searchSchema = z.strictObject({ query: z.string().trim().max(200).optional(), tag: z.string().trim().max(40).optional(), cursor });
export const getRecipeSchema = z.strictObject({ recipeId: uuid, version: version.optional(), notesCursor: cursor, sourceIds: sourceIds.optional() });
export const getCookingNoteSchema = z.strictObject({ recipeId: uuid, noteId: uuid });
export const saveRecipeSchema = z.strictObject({
  recipeId: uuid.optional(), expectedVersion: version.optional(), idempotencyKey: key,
  title: z.string().trim().min(1).max(200), body: z.string().min(1).max(60000),
  description: z.string().trim().max(280).optional(), background: z.string().max(10000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).transform(tags => [...new Set(tags.map(tag => tag.toLowerCase()))]),
  sources,
}).superRefine((input, ctx) => {
  if (!!input.recipeId !== (input.expectedVersion !== undefined)) ctx.addIssue({ code: 'custom', path: ['expectedVersion'], message: 'Edits require recipeId and expectedVersion together; new recipes omit both.' });
  for (const message of validateCitations(input.body, input.sources)) ctx.addIssue({ code: 'custom', path: ['body'], message });
  if (input.background !== undefined) for (const message of validateCitations(input.background, input.sources)) ctx.addIssue({ code: 'custom', path: ['background'], message });
  if (JSON.stringify(input).length > 1000000) ctx.addIssue({ code: 'custom', path: ['sources'], message: 'Keep the complete recipe under 1 MB.' });
});
export const addNoteSchema = z.strictObject({
  recipeId: uuid, body: z.string().trim().min(1).max(10000), cookedOn: z.iso.date().optional(),
  recipeVersion: version.optional(), sourceIds: sourceIds.optional(), idempotencyKey: key,
});
export const historySchema = z.strictObject({ recipeId: uuid, cursor });
