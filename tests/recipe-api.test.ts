import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ actor: vi.fn(), origin: vi.fn(), search: vi.fn(), get: vi.fn(), history: vi.fn(), save: vi.fn(), translation: vi.fn() }));
vi.mock('@/lib/server/auth', () => ({ requireActor: mocks.actor, assertSameOrigin: mocks.origin }));
vi.mock('@/lib/server/service', () => ({ searchRecipes: mocks.search, getRecipe: mocks.get, getRecipeHistory: mocks.history, saveRecipe: mocks.save, saveRecipeTranslation: mocks.translation }));
import { GET as search } from '@/app/api/recipes/route';
import { GET as get } from '@/app/api/recipes/[id]/route';
import { GET as history } from '@/app/api/recipes/[id]/history/route';
import { POST as translate } from '@/app/api/recipes/[id]/translations/route';
import { AppError, databaseError } from '@/lib/server/errors';
const id = '11111111-1111-4111-8111-111111111111';
const context = { params: Promise.resolve({ id }) };
beforeEach(() => {
  vi.clearAllMocks(); mocks.actor.mockResolvedValue({ householdId: 'household', userId: 'user', name: 'Sam' });
  for (const action of [mocks.search, mocks.get, mocks.history, mocks.translation]) action.mockResolvedValue({});
});
describe('recipe presentation and translation HTTP contracts', () => {
  it('passes locale and grouping through search while rejecting invalid boolean and locale strings', async () => {
    expect((await search(new Request('https://example.test/api/recipes?query=sopa&tag=soup&cursor=30&groupByDish=true&locale=es'))).status).toBe(200);
    expect(mocks.search.mock.calls[0][0]).toMatchObject({ query: 'sopa', tag: 'soup', cursor: 30, groupByDish: true, locale: 'es' });
    for (const query of ['groupByDish=all', 'locale=pt']) expect((await search(new Request(`https://example.test/api/recipes?${query}`))).status).toBe(400);
    expect(mocks.search).toHaveBeenCalledTimes(1);
  });
  it('keeps original and translation revisions distinct and preserves browser source access', async () => {
    await get(new Request(`https://example.test/api/recipes/${id}?version=2&locale=pt-BR&translationRevision=3`), context);
    expect(mocks.get.mock.calls[0][0]).toMatchObject({ recipeId: id, version: 2, locale: 'pt-BR', translationRevision: 3 });
    expect(mocks.get.mock.calls[0][2]).toEqual({ includeAllSourceText: true });
    expect((await get(new Request(`https://example.test/api/recipes/${id}?translationRevision=3`), context)).status).toBe(400);
  });
  it('requires both original version and locale when browsing translation history', async () => {
    await history(new Request(`https://example.test/api/recipes/${id}/history?version=2&locale=es&cursor=30`), context);
    expect(mocks.history.mock.calls[0][0]).toEqual({ recipeId: id, cursor: 30, translationFor: { version: 2, locale: 'es' } });
    expect((await history(new Request(`https://example.test/api/recipes/${id}/history?locale=es`), context)).status).toBe(400);
  });
  it('requires write permission and same-origin protection for translation saves', async () => {
    const body = { recipeVersion: 2, locale: 'es', expectedTranslationRevision: 0, title: 'Sopa', description: '', background: '', body: 'Cocinar.', idempotencyKey: 'translate-http-0001' };
    const request = () => new Request(`https://example.test/api/recipes/${id}/translations`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    expect((await translate(request(), context)).status).toBe(200);
    expect(mocks.origin).toHaveBeenCalledOnce();
    expect(mocks.actor.mock.calls[0][1]).toBe('write');
    expect(mocks.translation.mock.calls[0][0]).toEqual({ ...body, recipeId: id });
    mocks.origin.mockImplementationOnce(() => { throw new AppError(403, 'Wrong origin.', 'forbidden'); });
    expect((await translate(request(), context)).status).toBe(403);
    expect(mocks.translation).toHaveBeenCalledOnce();
  });
  it('maps scope and translation concurrency errors without hiding their distinct recovery paths', () => {
    for (const code of ['scope_required', 'scope_mismatch', 'translation_conflict', 'variation_conflict', 'version_conflict']) {
      try { databaseError({ code: 'P0001', message: code }); throw new Error('Expected a conflict'); }
      catch (error) { expect(error).toBeInstanceOf(AppError); expect(error).toMatchObject({ status: 409, code }); }
    }
  });
});
