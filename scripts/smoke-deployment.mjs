import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { mkdir, writeFile, chmod } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { registerDynamicClient, tokenRequest } from './lib/oauth-smoke.mjs';
import { assertDeploymentTarget } from './lib/deployment-target.mjs';

// Manual deployment acceptance only. Never add this script to npm test or CI.
// Supply --expect-project-ref and --expect-origin independently of the env file.
assertDeploymentTarget(process.argv.slice(2), process.env);
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const origin = process.env.APP_ORIGIN;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const adminKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const admin = createClient(supabaseUrl, adminKey, { auth: { persistSession: false, autoRefreshToken: false } });
const runId = randomUUID();
const householdId = randomUUID();
const email = `cookbook-qa-${runId}@example.test`;
const password = randomBytes(36).toString('base64url');
let userId, clientId, recipeId;
let userCreationAttempted = false, clientCreationAttempted = false;
let passed = false;
const cleanupFailures = [];
const journal = `.private/deployment-smoke-${runId}.json`;
await mkdir('.private', { recursive: true, mode: 0o700 }); await chmod('.private', 0o700);
async function record(status) {
  await writeFile(journal, JSON.stringify({ runId, householdId, temporaryEmail: email, temporaryClientName: `recetario:temporary-qa-${runId}`, userId, clientId, recipeId, status, checkedAt: new Date().toISOString(), cleanupFailures }, null, 2) + '\n', { mode: 0o600 });
  await chmod(journal, 0o600);
}
function checked(result, operation) {
  if (result.error) throw new Error(`${operation}: ${result.error.code || result.error.status || 'failed'}`);
  return result.data;
}
async function jsonResponse(response, operation, expected = 200) {
  const data = await response.json().catch(() => null);
  assert.equal(response.status, expected, `${operation}: HTTP ${response.status}, code ${data?.code || 'unavailable'}`);
  assert.ok(data, `${operation}: JSON response required`);
  return data;
}
let requestId = 0;
async function mcp(method, params, token, expectedStatus = 200) {
  const response = await fetch(`${origin}/api/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: ++requestId, method, params }) });
  assert.equal(response.status, expectedStatus, `MCP ${method}: HTTP ${response.status}`);
  const raw = await response.text();
  const event = raw.split('\n').find(line => line.startsWith('data:'));
  return JSON.parse(event ? event.slice(5).trim() : raw);
}
async function tool(name, input, token) {
  const response = await mcp('tools/call', { name, arguments: input }, token);
  assert.ok(!response.error, `MCP protocol ${name}: ${response.error?.code || 'error'}`);
  assert.notEqual(response.result?.isError, true, `MCP tool ${name} failed`);
  assert.ok(response.result?.structuredContent, `MCP tool ${name} omitted structured output`);
  return response.result.structuredContent.data;
}
await record('starting');
try {
  const metadata = await jsonResponse(await fetch(`${origin}/.well-known/oauth-protected-resource/api/mcp`), 'MCP discovery');
  assert.equal(metadata.resource, `${origin}/api/mcp`);
  const discovery = await jsonResponse(await fetch(`${supabaseUrl}/.well-known/oauth-authorization-server/auth/v1`), 'OAuth discovery');
  assert.deepEqual(metadata.authorization_servers, [discovery.issuer]);
  assert.ok(discovery.code_challenge_methods_supported.includes('S256'), 'PKCE S256 support');
  assert.ok(discovery.registration_endpoint, 'Automatic client registration is advertised');
  const settings = checked(await admin.from('cookbook_settings').select('mcp_audience').eq('singleton', true).single(), 'Read canonical audience');
  assert.equal(settings.mcp_audience, `${origin}/api/mcp`, 'Canonical audience matches the deployed MCP resource');
  const jwks = await jsonResponse(await fetch(`${supabaseUrl}/auth/v1/.well-known/jwks.json`), 'Signing keys');
  assert.ok(jwks.keys.some(key => ['ES256', 'RS256'].includes(key.alg)), 'Asymmetric OIDC signing key');
  const tools = await mcp('tools/list', {});
  assert.equal(tools.result.tools.length, 6);
  await mcp('tools/call', { name: 'search_recipes', arguments: {} }, undefined, 401);
  assert.equal((await fetch(`${origin}/api/connections`)).status, 401, 'Anonymous app access denied');

  // All identifiers are generated for this run; no real user lookup or mutation occurs.
  userCreationAttempted = true; await record('creating-user');
  const user = checked(await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: 'Temporary deployment QA' } }), 'Create temporary QA user');
  userId = user.user.id; await record('created-user');
  const jar = new Map();
  const browser = createServerClient(supabaseUrl, publicKey, { cookies: {
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: values => values.forEach(({ name, value }) => jar.set(name, value)),
  } });
  const cookie = () => [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
  checked(await browser.auth.signInWithPassword({ email, password }), 'Temporary password login');
  assert.equal((await fetch(`${origin}/api/connections`, { headers: { cookie: cookie() } })).status, 403, 'Signed-in uninvited user denied');

  const prior = checked(await admin.from('household_members').select('user_id').eq('household_id', householdId), 'Check isolated household identifier');
  assert.equal(prior.length, 0, 'Generated household must not already exist');
  checked(await admin.from('household_members').insert({ household_id: householdId, user_id: userId, display_name: 'Temporary deployment QA', active: true }), 'Create isolated QA membership');
  const initialConnections = await jsonResponse(await fetch(`${origin}/api/connections`, { headers: { cookie: cookie() } }), 'Read initial connections');
  assert.equal(initialConnections.connections.length, 0, 'Other household clients are not listed');
  const callback = `${origin}/smoke/callback/${runId}`;
  clientCreationAttempted = true; await record('creating-client');
  const registered = await registerDynamicClient(discovery, callback, `recetario:temporary-qa-${runId}`);
  clientId = registered.client_id; await record('created-client');
  const unapproved = checked(await admin.from('oauth_clients').select('client_id').eq('client_id', clientId), 'Check unapproved client');
  assert.equal(unapproved.length, 0, 'Anonymous registration does not grant application access');

  const verifier = randomBytes(32).toString('base64url');
  const state = randomUUID();
  const authorization = new URL(discovery.authorization_endpoint);
  for (const [key, value] of Object.entries({ client_id: clientId, redirect_uri: callback, response_type: 'code', scope: 'openid email profile phone', code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', state, resource: `${origin}/api/mcp` })) authorization.searchParams.set(key, value);
  const started = await fetch(authorization, { redirect: 'manual' });
  let location = started.headers.get('location');
  if (!location) { const data = await started.json().catch(() => null); location = data?.url || data?.redirect_url; }
  assert.ok(location, `Authorization redirects to consent (HTTP ${started.status})`);
  const consentUrl = new URL(location);
  assert.equal(consentUrl.origin, origin, 'Deployed consent origin');
  const authorizationId = consentUrl.searchParams.get('authorization_id'); assert.ok(authorizationId, 'Authorization identifier');
  const details = await jsonResponse(await fetch(`${origin}/api/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`, { headers: { cookie: cookie() } }), 'Read deployed consent');
  assert.equal(details.client, `recetario:temporary-qa-${runId}`);
  assert.equal(details.redirectHost, new URL(callback).host);
  const previewed = checked(await admin.from('oauth_clients').select('client_id').eq('client_id', clientId), 'Check consent preview');
  assert.equal(previewed.length, 0, 'Viewing consent does not register or grant access');
  const approved = await jsonResponse(await fetch(`${origin}/api/oauth/consent`, { method: 'POST', headers: { cookie: cookie(), origin, 'content-type': 'application/json' }, body: JSON.stringify({ authorizationId, approve: true, canWrite: true }) }), 'Approve deployed consent');
  const redirect = new URL(approved.redirect_url);
  assert.equal(redirect.origin + redirect.pathname, callback); assert.equal(redirect.searchParams.get('state'), state, 'State round trip');
  const code = redirect.searchParams.get('code'); assert.ok(code, 'Authorization code');
  const tokens = await jsonResponse(await fetch(discovery.token_endpoint, tokenRequest(registered, { grant_type: 'authorization_code', redirect_uri: callback, code, code_verifier: verifier, resource: `${origin}/api/mcp` })), 'PKCE token exchange');
  const claims = JSON.parse(Buffer.from(tokens.access_token.split('.')[1], 'base64url').toString());
  assert.equal(claims.sub, userId); assert.equal(claims.client_id, clientId); assert.equal(claims.aud, `${origin}/api/mcp`);
  assert.ok(tokens.id_token, 'OIDC id token');
  const empty = await tool('search_recipes', {}, tokens.access_token);
  assert.equal(empty.recipes.length, 0, 'Temporary household sees none of the real book');
  const connected = await jsonResponse(await fetch(`${origin}/api/connections`, { headers: { cookie: cookie() } }), 'Read own connection');
  assert.deepEqual(connected.connections.map(connection => connection.clientId), [clientId], 'Only this account’s approved connection appears');
  console.log('PASS: Deployed discovery, anonymous automatic registration, private access, and resource-bound PKCE/OIDC consent.');

  const source = { id: 'qa-fixture', name: 'Synthetic QA fixture', text: 'Temporary synthetic data for deployment verification only.' };
  const draft = { title: '[TEMPORARY QA] Deployment smoke recipe', description: 'Synthetic recipe for deployed cookbook verification.', background: 'Background preserved with [the fixture][qa-fixture].', body: 'Synthetic test only: stir water. [Fixture][qa-fixture]', tags: ['temporary-qa'], sources: [source] };
  const saved = await tool('save_recipe', { ...draft, idempotencyKey: runId }, tokens.access_token);
  recipeId = saved.id; await record('created-recipe');
  const recipe = await tool('get_recipe', { recipeId, sourceIds: ['qa-fixture'] }, tokens.access_token);
  assert.equal(recipe.recipe.authorName, 'Temporary deployment QA'); assert.equal(recipe.recipe.sources[0].text, source.text);
  assert.equal(recipe.recipe.description, draft.description); assert.equal(recipe.recipe.background, draft.background);
  assert.equal(recipe.provenance.createdById, userId); assert.equal(recipe.provenance.updatedById, userId);
  const search = await tool('search_recipes', { query: 'deployed cookbook verification', tag: 'temporary-qa' }, tokens.access_token);
  assert.equal(search.recipes[0].id, recipeId); assert.equal(search.recipes[0].description, draft.description);
  const note = await tool('add_cooking_note', { recipeId, recipeVersion: 1, body: 'Synthetic observation with [original material][qa-fixture].', sourceIds: ['qa-fixture'], idempotencyKey: `${runId}-note` }, tokens.access_token);
  const notePath = `${origin}/api/recipes/${recipeId}/notes/${note.id}`;
  assert.equal((await fetch(notePath)).status, 401, 'Deep-linked notes require authentication');
  const fetchedNote = await jsonResponse(await fetch(notePath, { headers: { cookie: cookie() } }), 'Read isolated note link');
  assert.equal(fetchedNote.sources[0].text, source.text, 'Deep-linked note retains full source snapshot');
  assert.equal((await fetch(`${origin}/api/recipes/${randomUUID()}/notes/${note.id}`, { headers: { cookie: cookie() } })).status, 404, 'Note link is recipe scoped');
  const afterNote = await tool('get_recipe', { recipeId }, tokens.access_token);
  assert.deepEqual(afterNote.provenance, recipe.provenance, 'Notes do not change recipe authorship or update time');
  const { description: _description, background: _background, ...legacyDraft } = draft;
  await tool('save_recipe', { ...legacyDraft, recipeId, expectedVersion: 1, idempotencyKey: `${runId}-legacy` }, tokens.access_token);
  const revised = await tool('get_recipe', { recipeId }, tokens.access_token);
  assert.equal(revised.recipe.version, 2); assert.equal(revised.recipe.description, draft.description); assert.equal(revised.recipe.background, draft.background);
  assert.equal(revised.provenance.createdAt, recipe.provenance.createdAt, 'Original creation date remains intact');
  console.log('PASS: Deployed descriptions, background, search filters, attribution, legacy edits, and scoped note references.');
  const persisted = checked(await admin.from('recipes').select('household_id').eq('id', recipeId).single(), 'Check isolated recipe ownership');
  assert.equal(persisted.household_id, householdId);
  const refreshed = await jsonResponse(await fetch(discovery.token_endpoint, tokenRequest(registered, { grant_type: 'refresh_token', refresh_token: tokens.refresh_token, resource: `${origin}/api/mcp` })), 'Refresh deployed OAuth token');
  const afterRefresh = await tool('get_recipe', { recipeId }, refreshed.access_token);
  assert.equal(afterRefresh.recipe.id, recipeId);
  await jsonResponse(await fetch(`${origin}/api/connections`, { method: 'POST', headers: { cookie: cookie(), origin, 'content-type': 'application/json' }, body: JSON.stringify({ clientId, action: 'revoke' }) }), 'Revoke temporary client grant');
  await mcp('tools/call', { name: 'get_recipe', arguments: { recipeId } }, refreshed.access_token, 403);
  console.log('PASS: Deployed MCP save/read, original source preservation, token refresh, and immediate revocation.');
  passed = true;
} catch (error) {
  console.error(`Deployment smoke failed: ${error instanceof Error ? error.message : 'unknown failure'}`);
  process.exitCode = 1;
} finally {
  // This is the only deletion path. Every filter is a generated ID held by this run.
  // Clean even after a partial failure; retain the private journal for recovery after interruption.
  async function cleanup(label, action) {
    try { checked(await action(), label); } catch { cleanupFailures.push(label); }
  }
  if (userCreationAttempted && !userId) cleanupFailures.push('temporary auth user creation outcome unknown');
  if (clientCreationAttempted && !clientId) cleanupFailures.push('temporary OAuth client creation outcome unknown');
  if (userId) {
    await cleanup('recipe_translations', () => admin.from('recipe_translations').delete().eq('household_id', householdId));
    await cleanup('write_receipts', () => admin.from('write_receipts').delete().eq('household_id', householdId).eq('user_id', userId));
    await cleanup('cooking_notes', () => admin.from('cooking_notes').delete().eq('household_id', householdId));
    await cleanup('recipe_versions', () => admin.from('recipe_versions').delete().eq('household_id', householdId));
    await cleanup('recipe_families', () => admin.from('recipe_families').delete().eq('household_id', householdId));
    await cleanup('recipes', () => admin.from('recipes').delete().eq('household_id', householdId));
    await cleanup('app_grants', () => admin.from('app_grants').delete().eq('household_id', householdId).eq('user_id', userId));
    await cleanup('household_members', () => admin.from('household_members').delete().eq('household_id', householdId).eq('user_id', userId));
  }
  if (clientId) {
    await cleanup('oauth_clients', () => admin.from('oauth_clients').delete().eq('client_id', clientId));
    await cleanup('auth OAuth client', () => admin.auth.admin.oauth.deleteClient(clientId));
  }
  if (userId) await cleanup('auth user', () => admin.auth.admin.deleteUser(userId));

  for (const table of ['recipe_translations', 'write_receipts', 'cooking_notes', 'recipe_versions', 'recipe_families', 'recipes', 'app_grants', 'household_members']) {
    try {
      const result = await admin.from(table).select('*', { count: 'exact', head: true }).eq('household_id', householdId);
      checked(result, `Verify ${table} cleanup`);
      if (result.count !== 0) cleanupFailures.push(`remaining ${table}`);
    } catch { cleanupFailures.push(`verify ${table}`); }
  }
  if (clientId) {
    try {
      const rows = checked(await admin.from('oauth_clients').select('client_id').eq('client_id', clientId), 'Verify client cleanup');
      if (rows.length) cleanupFailures.push('remaining oauth_clients');
      const deleted = await admin.auth.admin.oauth.getClient(clientId);
      if (!deleted.error || deleted.error.status !== 404) cleanupFailures.push('verify auth OAuth client');
    } catch { cleanupFailures.push('verify OAuth client deletion'); }
  }
  if (userId) {
    try {
      const deleted = await admin.auth.admin.getUserById(userId);
      if (!deleted.error || deleted.error.status !== 404) cleanupFailures.push('verify auth user');
    } catch { cleanupFailures.push('verify auth user deletion'); }
  }
  await record(cleanupFailures.length ? 'cleanup-required' : passed ? 'passed-and-cleaned' : 'failed-and-cleaned');
  if (cleanupFailures.length) {
    console.error(`Cleanup needs attention: ${cleanupFailures.join(', ')}. Exact temporary IDs are in the private deployment-smoke journal.`);
    process.exitCode = 1;
  } else console.log('PASS: All temporary test rows, the OAuth client, and the QA auth user were deleted and verified absent.');
}
