import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const mocks = vi.hoisted(() => ({ actor: vi.fn(), search: vi.fn(), get: vi.fn(), save: vi.fn(), translation: vi.fn(), note: vi.fn(), history: vi.fn() }));
vi.mock('@/lib/server/auth', () => ({ requireActor: mocks.actor }));
vi.mock('@/lib/server/service', () => ({ searchRecipes: mocks.search, getRecipe: mocks.get, saveRecipe: mocks.save, saveRecipeTranslation: mocks.translation, addCookingNote: mocks.note, getRecipeHistory: mocks.history }));
import { POST } from '@/app/api/mcp/route';
import { AppError } from '@/lib/server/errors';

const recipeId = '00000000-0000-4000-8000-000000000001';
function request(method: string, params: unknown = {}, authenticated = false) {
  return new Request('https://cookbook.example/api/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(authenticated ? { authorization: 'Bearer user-token' } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
}
async function payload(response: Response) {
  const body = await response.text();
  if (body.startsWith('event:') || body.startsWith('data:')) {
    const line = body.split('\n').find(line => line.startsWith('data:'));
    return JSON.parse(line!.slice(5).trim());
  }
  return JSON.parse(body);
}
beforeEach(() => {
  vi.clearAllMocks(); process.env.APP_ORIGIN = 'https://cookbook.example';
  mocks.actor.mockResolvedValue({ userId: 'user-sam', householdId: 'household', name: 'Sam', clientId: 'claude', supabase: {} });
  mocks.search.mockResolvedValue({ recipes: [], nextCursor: null });
  mocks.save.mockResolvedValue({ id: recipeId, version: 1 });
});

describe('remote MCP endpoint', () => {
  it('adds a separate translation tool without changing the existing tool names or required save fields', async () => {
    const response = await POST(request('tools/list'));
    expect(response.status).toBe(200);
    const data = await payload(response);
    expect(data.result.tools.map((tool: { name: string }) => tool.name)).toEqual(['search_recipes', 'get_recipe', 'save_recipe', 'save_recipe_translation', 'add_cooking_note', 'get_recipe_history']);
    const save = data.result.tools.find((tool: { name: string }) => tool.name === 'save_recipe');
    expect(save.inputSchema.properties.description.maxLength).toBe(280);
    expect(save.inputSchema.properties.background.maxLength).toBe(10000);
    expect(save.inputSchema.required).not.toContain('description');
    expect(save.inputSchema.required).not.toContain('background');
    expect(save.inputSchema.required).not.toContain('confirmedScope');
    expect(save.description).toContain('BEFORE EVERY COOKING EDIT');
    expect(mocks.actor).not.toHaveBeenCalled(); expect(mocks.search).not.toHaveBeenCalled();
  });
  it('saves translations through write permission without invoking canonical saves', async () => {
    const input = { recipeId, recipeVersion: 2, locale: 'pt-BR', expectedTranslationRevision: 0, title: 'Sopa', description: '', background: '', body: 'Cozinhe por 25 minutos.', idempotencyKey: 'translate-0001' };
    mocks.translation.mockResolvedValue({ recipeId, recipeVersion: 2, locale: 'pt-BR', translationRevision: 1 });
    const result = await payload(await POST(request('tools/call', { name: 'save_recipe_translation', arguments: input }, true)));
    expect(result.result.isError).not.toBe(true);
    expect(mocks.translation.mock.calls[0][0]).toEqual(input);
    expect(mocks.actor.mock.calls.some(call => call[1] === 'write')).toBe(true);
    expect(mocks.save).not.toHaveBeenCalled();
    expect(result.result.structuredContent.links[recipeId]).toContain(`/recipes/${recipeId}`);
  });
  it('passes explicit variation scope and independent updates together and returns a scope error without rewriting it', async () => {
    const siblingId = '00000000-0000-4000-8000-000000000002';
    const content = { title: 'Soup', body: 'Simmer 25 minutes.', tags: [], sources: [] };
    const input = { ...content, recipeId, expectedVersion: 2, confirmedScope: { recipeIds: [recipeId, siblingId] }, additionalUpdates: [{ ...content, recipeId: siblingId, expectedVersion: 1, body: 'Simmer 35 minutes at altitude.' }], idempotencyKey: 'family-change-0001' };
    await POST(request('tools/call', { name: 'save_recipe', arguments: input }, true));
    expect(mocks.save.mock.calls[0][0]).toEqual(input);
    mocks.save.mockRejectedValueOnce(new AppError(409, 'Ask which variations.', 'scope_required'));
    const rejected = await payload(await POST(request('tools/call', { name: 'save_recipe', arguments: { ...content, recipeId, expectedVersion: 2, idempotencyKey: 'old-grouped-0001' } }, true)));
    expect(JSON.parse(rejected.result.content[0].text).code).toBe('scope_required');
  });
  it('preserves locale, grouped search and exact historical translation selectors', async () => {
    mocks.get.mockResolvedValue({}); mocks.history.mockResolvedValue({ translations: [], versions: [], nextCursor: null });
    await POST(request('tools/call', { name: 'search_recipes', arguments: { query: 'sopa', locale: 'es', groupByDish: true, cursor: 30 } }, true));
    expect(mocks.search.mock.calls[0][0]).toEqual({ query: 'sopa', locale: 'es', groupByDish: true, cursor: 30 });
    await POST(request('tools/call', { name: 'get_recipe', arguments: { recipeId, version: 2, locale: 'es', translationRevision: 1 } }, true));
    expect(mocks.get.mock.calls[0][0]).toEqual({ recipeId, version: 2, locale: 'es', translationRevision: 1 });
    await POST(request('tools/call', { name: 'get_recipe_history', arguments: { recipeId, translationFor: { version: 2, locale: 'es' }, cursor: 30 } }, true));
    expect(mocks.history.mock.calls[0][0]).toEqual({ recipeId, translationFor: { version: 2, locale: 'es' }, cursor: 30 });
  });
  it('returns direct links for sibling variations without treating the family ID as a recipe', async () => {
    const siblingId = '00000000-0000-4000-8000-000000000002';
    const familyId = '00000000-0000-4000-8000-000000000003';
    mocks.get.mockResolvedValue({ recipe: { id: recipeId, version: 1 }, family: { id: familyId, defaultRecipeId: recipeId, variations: [{ id: recipeId, name: 'Original', currentVersion: 1 }, { id: siblingId, name: 'High altitude', currentVersion: 2 }] } });
    const result = await payload(await POST(request('tools/call', { name: 'get_recipe', arguments: { recipeId } }, true)));
    expect(result.result.structuredContent.links).toEqual({ [recipeId]: `https://cookbook.example/recipes/${recipeId}`, [siblingId]: `https://cookbook.example/recipes/${siblingId}` });
  });
  it('challenges tool calls without a bearer even when sent from the browser', async () => {
    const response = await POST(request('tools/call', { name: 'search_recipes', arguments: {} }));
    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toContain('/.well-known/oauth-protected-resource/api/mcp');
    expect(mocks.search).not.toHaveBeenCalled();
  });
  it('does not expose tool results through batched or unknown methods', async () => {
    const batch = new Request('https://cookbook.example/api/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify([{ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'search_recipes', arguments: {} } }]) });
    expect((await POST(batch)).status).toBe(401);
    expect((await POST(request('private/read'))).status).toBe(401);
  });
  it('requires write permission and returns the persisted recipe link', async () => {
    const response = await POST(request('tools/call', { name: 'save_recipe', arguments: { title: 'Family soup', body: 'Simmer gently.', tags: [], sources: [], idempotencyKey: 'first-soup-0001' } }, true));
    const data = await payload(response);
    expect(data.result.isError).not.toBe(true);
    expect(mocks.actor.mock.calls.some(call => call[1] === 'write')).toBe(true);
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(mocks.save.mock.calls[0][0]).not.toHaveProperty('description');
    expect(mocks.save.mock.calls[0][0]).not.toHaveProperty('background');
    expect(data.result.structuredContent.links[recipeId]).toBe(`https://cookbook.example/recipes/${recipeId}`);
  });
  it('passes authored description/background and query/tag pagination through the existing tools', async () => {
    const description = 'A gently simmered family soup.';
    const background = 'Based on the [family card][family].';
    const response = await POST(request('tools/call', { name: 'save_recipe', arguments: { title: 'Soup', description, background, body: 'Simmer.', tags: ['soup'], sources: [{ id: 'family', name: 'Family card' }], idempotencyKey: 'authored-text-0001' } }, true));
    expect((await payload(response)).result.isError).not.toBe(true);
    expect(mocks.save.mock.calls[0][0]).toMatchObject({ description, background });
    await POST(request('tools/call', { name: 'search_recipes', arguments: { query: 'family', tag: 'soup', cursor: 20 } }, true));
    expect(mocks.search.mock.calls[0][0]).toEqual({ query: 'family', tag: 'soup', cursor: 20 });
  });
  it('returns a useful conflict without overwriting a newer version', async () => {
    mocks.save.mockRejectedValue(new AppError(409, 'Reload the current recipe.', 'version_conflict'));
    const response = await POST(request('tools/call', { name: 'save_recipe', arguments: { recipeId, expectedVersion: 1, title: 'Soup', body: 'Simmer.', tags: [], sources: [], idempotencyKey: 'stale-save-0001' } }, true));
    const data = await payload(response);
    expect(data.result.isError).toBe(true);
    expect(JSON.parse(data.result.content[0].text).code).toBe('version_conflict');
  });
  it('does not invoke a service for invalid input', async () => {
    const response = await POST(request('tools/call', { name: 'get_recipe', arguments: { recipeId: 'not-a-uuid' } }, true));
    const data = await payload(response);
    expect(data.error || data.result?.isError).toBeTruthy(); expect(mocks.get).not.toHaveBeenCalled();
  });
  it('rejects malformed JSON before invoking the handler', async () => {
    const response = await POST(new Request('https://cookbook.example/api/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{broken' }));
    expect(response.status).toBe(400); expect(mocks.actor).not.toHaveBeenCalled();
  });
});
