import { describe, expect, it } from 'vitest';
import { getCitationIds, resolveSourceReferences, validateCitations } from '../src/lib/citations';
import { addNoteSchema, getRecipeSchema, historySchema, saveRecipeSchema, saveRecipeTranslationSchema, searchSchema } from '../src/lib/schemas';

const recipe = { title: 'Family soup', body: 'Use the [family method][grandma].', tags: ['Soup', 'soup'], sources: [{ id: 'grandma', name: 'Grandma', text: 'Original instructions.' }], idempotencyKey: 'recipe-key-0001' };
describe('recipe contracts and source attribution', () => {
  it('preserves source text and accepts named family sources without a URL', () => {
    const parsed = saveRecipeSchema.parse(recipe);
    expect(parsed.sources[0].text).toBe('Original instructions.');
    expect(parsed.tags).toEqual(['soup']);
  });
  it('rejects nonexistent citations, duplicate source IDs and caller-supplied authorship', () => {
    expect(saveRecipeSchema.safeParse({ ...recipe, body: '[Unknown][missing]' }).success).toBe(false);
    expect(saveRecipeSchema.safeParse({ ...recipe, sources: [recipe.sources[0], recipe.sources[0]] }).success).toBe(false);
    expect(saveRecipeSchema.safeParse({ ...recipe, authorId: 'someone-else' }).success).toBe(false);
  });
  it('requires a version fence only when editing an existing recipe', () => {
    const recipeId = '11111111-1111-4111-8111-111111111111';
    expect(saveRecipeSchema.safeParse({ ...recipe, recipeId }).success).toBe(false);
    expect(saveRecipeSchema.safeParse({ ...recipe, expectedVersion: 1 }).success).toBe(false);
    expect(saveRecipeSchema.safeParse({ ...recipe, recipeId, expectedVersion: 1 }).success).toBe(true);
  });
  it('rejects unsafe source URLs and generated-definition overrides', () => {
    expect(saveRecipeSchema.safeParse({ ...recipe, sources: [{ id: 'grandma', name: 'Grandma', url: 'javascript:alert(1)' }] }).success).toBe(false);
    expect(validateCitations('[Family][grandma]\n\n[grandma]: https://elsewhere.example', recipe.sources)).toHaveLength(1);
  });
  it('finds unique references and supports independent recipe/note source anchors', () => {
    expect(getCitationIds('[First][grandma] and [again][grandma]')).toEqual(['grandma']);
    expect(resolveSourceReferences(recipe.body, recipe.sources)).toContain('[grandma]: #source-grandma');
    expect(resolveSourceReferences(recipe.body, recipe.sources, 'note-123-source-')).toContain('[grandma]: #note-123-source-grandma');
    expect(() => resolveSourceReferences(recipe.body, recipe.sources, 'bad\n')).toThrow();
  });
  it('keeps omission distinct from an explicit empty source selection', () => {
    const recipeId = '11111111-1111-4111-8111-111111111111';
    expect(getRecipeSchema.parse({ recipeId }).sourceIds).toBeUndefined();
    expect(getRecipeSchema.parse({ recipeId, sourceIds: [] }).sourceIds).toEqual([]);
    expect(addNoteSchema.parse({ recipeId, body: 'Less salt next time.', idempotencyKey: 'note-key-00001' }).recipeVersion).toBeUndefined();
    expect(addNoteSchema.safeParse({ recipeId, body: 'Note', cookedOn: '2026-02-30', idempotencyKey: 'note-key-00001' }).success).toBe(false);
  });
  it('keeps omitted new recipe fields distinct from explicit clearing', () => {
    const legacy = saveRecipeSchema.parse(recipe);
    expect(legacy.description).toBeUndefined();
    expect(legacy.background).toBeUndefined();
    const cleared = saveRecipeSchema.parse({ ...recipe, description: '', background: '' });
    expect(cleared.description).toBe('');
    expect(cleared.background).toBe('');
  });
  it('validates background source references and bounds context fields', () => {
    expect(saveRecipeSchema.safeParse({ ...recipe, background: 'Inspired by [Grandma][grandma].' }).success).toBe(true);
    expect(saveRecipeSchema.safeParse({ ...recipe, background: 'Inspired by [unknown][missing].' }).success).toBe(false);
    expect(saveRecipeSchema.safeParse({ ...recipe, description: 'x'.repeat(281) }).success).toBe(false);
    expect(saveRecipeSchema.safeParse({ ...recipe, background: 'x'.repeat(10001) }).success).toBe(false);
  });
  it('preserves the exact legacy parsed payload without adding locale, grouping or scope defaults', () => {
    expect(saveRecipeSchema.parse(recipe)).toEqual({ ...recipe, tags: ['soup'] });
    expect(searchSchema.parse({})).toEqual({});
  });
  it('requires an exact named source version for a new variation', () => {
    const variationOf = { recipeId: '11111111-1111-4111-8111-111111111111', version: 2 };
    expect(saveRecipeSchema.safeParse({ ...recipe, variationOf, variationName: 'High altitude' }).success).toBe(true);
    expect(saveRecipeSchema.safeParse({ ...recipe, variationOf }).success).toBe(false);
    expect(saveRecipeSchema.safeParse({ ...recipe, variationName: 'High altitude' }).success).toBe(false);
    expect(saveRecipeSchema.safeParse({ ...recipe, variationOf, variationName: 'High altitude', recipeId: variationOf.recipeId, expectedVersion: 2 }).success).toBe(false);
  });
  it('requires confirmed scope to exactly match unique independently validated edits', () => {
    const recipeId = '11111111-1111-4111-8111-111111111111';
    const siblingId = '22222222-2222-4222-8222-222222222222';
    const { idempotencyKey: _, ...content } = recipe;
    const update = { ...content, recipeId: siblingId, expectedVersion: 2 };
    const input = { ...recipe, recipeId, expectedVersion: 1, confirmedScope: { recipeIds: [recipeId, siblingId] }, additionalUpdates: [update] };
    expect(saveRecipeSchema.safeParse(input).success).toBe(true);
    expect(saveRecipeSchema.safeParse({ ...input, confirmedScope: { recipeIds: [recipeId] } }).success).toBe(false);
    expect(saveRecipeSchema.safeParse({ ...input, additionalUpdates: [{ ...update, recipeId }] }).success).toBe(false);
    expect(saveRecipeSchema.safeParse({ ...input, additionalUpdates: [{ ...update, body: '[Missing][lost]' }] }).success).toBe(false);
    expect(saveRecipeSchema.safeParse({ ...input, confirmedScope: undefined }).success).toBe(false);
  });
  it('bounds translations and keeps them separate from canonical sources, authorship and cooking metadata', () => {
    const input = { recipeId: '11111111-1111-4111-8111-111111111111', recipeVersion: 1, locale: 'pt-BR', expectedTranslationRevision: 0, title: 'Sopa', description: '', background: '', body: 'Cozinhe.', idempotencyKey: 'translation-0001' };
    expect(saveRecipeTranslationSchema.parse(input)).toEqual(input);
    for (const extra of [{ sources: [] }, { tags: [] }, { authorId: 'other' }, { locale: 'pt' }, { expectedTranslationRevision: -1 }, { description: 'x'.repeat(281) }]) expect(saveRecipeTranslationSchema.safeParse({ ...input, ...extra }).success).toBe(false);
    expect(getRecipeSchema.safeParse({ recipeId: input.recipeId, translationRevision: 1 }).success).toBe(false);
    expect(historySchema.safeParse({ recipeId: input.recipeId, translationFor: { version: 1, locale: 'pt-BR' } }).success).toBe(true);
  });
});
