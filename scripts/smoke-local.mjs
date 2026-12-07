import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { mkdir, writeFile, chmod } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { oauthClientRows } from './lib/oauth-admin.mjs';
import { registerDynamicClient, tokenRequest } from './lib/oauth-smoke.mjs';

// Synthetic local data only. Deliberately refuse every cloud or other local project.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const adminKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const origin = process.env.APP_ORIGIN;
assert.equal(supabaseUrl, 'http://127.0.0.1:56521', 'Only the isolated local Supabase on 56521 is allowed.');
assert.equal(origin, 'http://127.0.0.1:3050', 'Only the local cookbook on 3050 is allowed.');
assert.ok(publicKey && adminKey, 'Local Supabase credentials are required.');
const anonymous = createClient(supabaseUrl, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
const signup = await anonymous.auth.signUp({ email: `recetario-signup-${randomUUID()}@example.test`, password: randomBytes(24).toString('base64url') });
assert.equal(signup.error?.code, 'signup_disabled', 'Anonymous email signup remains disabled while invited users can sign in');
assert.equal(signup.data.user, null, 'A rejected signup creates no user');
assert.equal(signup.data.session, null, 'A rejected signup grants no session');
console.log('PASS: Anonymous signup is disabled.');
const admin = createClient(supabaseUrl, adminKey, { auth: { persistSession: false, autoRefreshToken: false } });
function checked(result, operation) {
  if (result.error) throw new Error(`${operation}: ${result.error.code || result.error.status || 'failed'}`);
  return result.data;
}
checked(await admin.from('cookbook_settings').upsert({ singleton: true, mcp_audience: `${origin}/api/mcp` }), 'Configure local canonical MCP resource');
async function jsonResponse(response, operation, expected = 200) {
  const data = await response.json().catch(() => null);
  assert.equal(response.status, expected, `${operation}: HTTP ${response.status}, code ${data?.code || data?.error || 'unknown'}`);
  assert.ok(data, `${operation}: JSON response required`);
  return data;
}
const discovery = await jsonResponse(await fetch(`${supabaseUrl}/auth/v1/.well-known/oauth-authorization-server`), 'OAuth discovery');
assert.ok(discovery.code_challenge_methods_supported.includes('S256'), 'PKCE S256 support');
const jwks = await jsonResponse(await fetch(`${supabaseUrl}/auth/v1/.well-known/jwks.json`), 'Signing keys');
assert.ok(jwks.keys.some(key => key.alg === 'ES256' || key.alg === 'RS256'), 'Asymmetric signing required for openid');
const metadata = await jsonResponse(await fetch(`${origin}/.well-known/oauth-protected-resource/api/mcp`), 'MCP metadata');
assert.equal(metadata.resource, `${origin}/api/mcp`);
assert.equal(metadata.resource_name, process.env.NEXT_PUBLIC_BOOK_NAME?.trim() || 'Recetario', 'Discovery uses only the configured public book name');
assert.deepEqual(metadata.authorization_servers, [discovery.issuer]);
for (const [locale, title, password, connect] of [
  ['en', 'Our recipe book.', 'Password', 'Connect your agent.'],
  ['es', 'Nuestro recetario.', 'Contraseña', 'Conecta tu agente.'],
  ['pt-BR', 'Nosso livro de receitas.', 'Senha', 'Conecte seu agente.'],
]) {
  const headers = { cookie: `recetario_locale=${locale}` };
  const login = await fetch(`${origin}/login`, { headers });
  assert.equal(login.status, 200, `Login renders in ${locale}`);
  const html = await login.text();
  assert.ok(html.includes(`<html lang="${locale}">`), 'Server-rendered document language follows locale cookie');
  assert.ok(html.includes(title) && html.includes(password), 'Login title and password label are localized');
  assert.equal((html.match(/type="password"/g) || []).length, 1, 'Locale does not duplicate sign-in controls');
  assert.equal((html.match(/aria-pressed="true"/g) || []).length, 1, 'One interface language is selected');
  const consent = await fetch(`${origin}/oauth/consent`, { headers });
  assert.equal(consent.status, 200);
  const consentHtml = await consent.text();
  assert.ok(consentHtml.includes(`<html lang="${locale}">`) && consentHtml.includes(connect), 'Consent shell uses the same interface locale');
}
console.log('PASS: EN/ES/PT-BR server-rendered login and consent language controls.');

const knownUsers = [];
for (let page = 1; ; page++) {
  const data = checked(await admin.auth.admin.listUsers({ page, perPage: 100 }), 'List synthetic users');
  knownUsers.push(...data.users);
  if (data.users.length < 100) break;
}
const members = [];
for (const [name, email] of [['Sam', 'recetario-sam-smoke@example.test'], ['Alex', 'recetario-alex-smoke@example.test'], ['Outside', 'recetario-outsider-smoke@example.test']]) {
  const password = randomBytes(24).toString('base64url');
  const existing = knownUsers.find(user => user.email === email);
  const data = checked(existing ? await admin.auth.admin.updateUserById(existing.id, { password, email_confirm: true }) : await admin.auth.admin.createUser({ email, password, email_confirm: true }), 'Provision synthetic user');
  members.push({ name, email, password, userId: data.user.id });
}
const previous = checked(await admin.from('household_members').select('household_id').eq('user_id', members[0].userId), 'Find synthetic household');
const householdId = previous[0]?.household_id || randomUUID();
checked(await admin.from('household_members').upsert(members.slice(0, 2).map(member => ({ household_id: householdId, user_id: member.userId, display_name: member.name, active: true })), { onConflict: 'household_id,user_id' }), 'Create synthetic household');

const callback = `${origin}/smoke/oauth-callback`;
const clients = oauthClientRows(checked(await admin.auth.admin.oauth.listClients({ page: 1, perPage: 100 }), 'List OAuth clients'));
let registered = clients.find(client => client.client_name === 'recetario:Local smoke');
registered = registered
  ? checked(await admin.auth.admin.oauth.updateClient(registered.client_id, { redirect_uris: [callback], token_endpoint_auth_method: 'none' }), 'Update smoke OAuth client')
  : checked(await admin.auth.admin.oauth.createClient({ client_name: 'recetario:Local smoke', redirect_uris: [callback], token_endpoint_auth_method: 'none', scope: 'openid' }), 'Create smoke OAuth client');
checked(await admin.from('oauth_clients').upsert({ client_id: registered.client_id, name: 'Local smoke', audience: `${origin}/api/mcp`, redirect_uris: [callback], active: true }), 'Register smoke application client');

await mkdir('.private', { recursive: true, mode: 0o700 }); await chmod('.private', 0o700);
await writeFile('.private/local-smoke.json', JSON.stringify({ origin, householdId, clientId: registered.client_id, members }, null, 2) + '\n', { mode: 0o600 });
await chmod('.private/local-smoke.json', 0o600);

async function browserFor(member) {
  const jar = new Map();
  const client = createServerClient(supabaseUrl, publicKey, { cookies: {
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: values => values.forEach(({ name, value }) => jar.set(name, value)),
  } });
  checked(await client.auth.signInWithPassword({ email: member.email, password: member.password }), 'Synthetic password login');
  const cookie = () => [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
  return { client, cookie, member };
}
const sam = await browserFor(members[0]);
const alex = await browserFor(members[1]);
const outsider = await browserFor(members[2]);
// Remove only synthetic users' previous grants so the empty-connections state is exercised.
checked(await admin.from('app_grants').delete().eq('household_id', householdId).in('user_id', members.slice(0, 2).map(member => member.userId)), 'Reset synthetic grants');
const emptyConnections = await jsonResponse(await fetch(`${origin}/api/connections`, { headers: { cookie: sam.cookie() } }), 'Read empty connections');
assert.equal(emptyConnections.connections.length, 0, 'Unconnected pre-registered clients are not shown');
for (const locale of ['es', 'pt-BR', 'en']) {
  const sameSession = await jsonResponse(await fetch(`${origin}/api/connections`, { headers: { cookie: `${sam.cookie()}; recetario_locale=${locale}` } }), 'Switch locale without recreating session');
  assert.equal(sameSession.connections.length, 0, 'Locale choice preserves the signed-in session and its grants');
}
const publicClient = await registerDynamicClient(discovery, callback, 'Public dynamic smoke', 'none');
const confidentialClient = await registerDynamicClient(discovery, callback, 'Confidential dynamic smoke', 'client_secret_post');
for (const dynamic of [publicClient, confidentialClient]) {
  const rows = checked(await admin.from('oauth_clients').select('client_id').eq('client_id', dynamic.client_id), 'Check unapproved DCR registration');
  assert.equal(rows.length, 0, 'Anonymous DCR never grants application access or inserts registry entries');
}

async function connect(browser, oauthClient = registered, expectedName = 'Local smoke') {
  // Reset only this synthetic user's own consent so reruns cover the first-connection UI.
  await browser.client.auth.oauth.revokeGrant({ clientId: oauthClient.client_id });
  const verifier = randomBytes(32).toString('base64url');
  const state = randomUUID();
  const authorization = new URL(discovery.authorization_endpoint);
  for (const [key, value] of Object.entries({ client_id: oauthClient.client_id, redirect_uri: callback, response_type: 'code', scope: 'openid email profile phone', code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', state, resource: `${origin}/api/mcp` })) authorization.searchParams.set(key, value);
  const started = await fetch(authorization, { redirect: 'manual' });
  let location = started.headers.get('location');
  if (!location) {
    const data = await started.json().catch(() => null);
    location = data?.url || data?.redirect_url;
  }
  assert.ok(location, `Authorize request must redirect (HTTP ${started.status}).`);
  const consent = new URL(location);
  assert.equal(consent.origin, origin, 'Consent hosted in the cookbook');
  const authorizationId = consent.searchParams.get('authorization_id');
  assert.ok(authorizationId, 'Consent authorization identifier');
  const guest = await fetch(`${origin}/api/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`);
  assert.equal(guest.status, 401, 'Consent requires sign-in');
  const details = await jsonResponse(await fetch(`${origin}/api/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`, { headers: { cookie: browser.cookie() } }), 'Read consent');
  assert.equal(details.client, expectedName);
  assert.equal(details.redirectHost, new URL(callback).host);
  if (oauthClient !== registered) {
    const beforeApproval = checked(await admin.from('oauth_clients').select('client_id').eq('client_id', oauthClient.client_id), 'Check consent preview');
    assert.equal(beforeApproval.length, 0, 'Reading the consent page never registers an unapproved client');
  }
  const approved = await jsonResponse(await fetch(`${origin}/api/oauth/consent`, { method: 'POST', headers: { cookie: browser.cookie(), origin, 'content-type': 'application/json' }, body: JSON.stringify({ authorizationId, approve: true, canWrite: true }) }), 'Approve consent');
  const redirected = new URL(approved.redirect_url);
  assert.equal(redirected.origin + redirected.pathname, callback);
  assert.equal(redirected.searchParams.get('state'), state, 'OAuth state preserved');
  const code = redirected.searchParams.get('code'); assert.ok(code, 'Authorization code');
  const tokens = await jsonResponse(await fetch(discovery.token_endpoint, tokenRequest(oauthClient, { grant_type: 'authorization_code', redirect_uri: callback, code, code_verifier: verifier, resource: `${origin}/api/mcp` })), 'Exchange PKCE code');
  const claims = JSON.parse(Buffer.from(tokens.access_token.split('.')[1], 'base64url').toString());
  assert.equal(claims.sub, browser.member.userId, 'Token retains authenticated user');
  assert.equal(claims.client_id, oauthClient.client_id, 'Token identifies registered client');
  assert.equal(claims.aud, `${origin}/api/mcp`, 'Hook binds MCP audience');
  assert.ok(tokens.id_token, 'OIDC id token issued');
  return tokens;
}
const samTokens = await connect(sam, publicClient, 'Public dynamic smoke');
const alexTokens = await connect(alex);
const confidentialTokens = await connect(sam, confidentialClient, 'Confidential dynamic smoke');
console.log('PASS: Two independent users, public and confidential anonymous DCR, broad OIDC scopes, and existing manual-client consent.');

let requestId = 0;
async function mcp(method, params, token, expectedStatus = 200) {
  const response = await fetch(`${origin}/api/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: ++requestId, method, params }) });
  assert.equal(response.status, expectedStatus, `MCP ${method}: HTTP ${response.status}`);
  const raw = await response.text();
  const dataLine = raw.split('\n').find(line => line.startsWith('data:'));
  return JSON.parse(dataLine ? dataLine.slice(5).trim() : raw);
}
async function tool(name, input, token, errorCode) {
  const response = await mcp('tools/call', { name, arguments: input }, token);
  assert.ok(!response.error, `MCP protocol ${name}: ${response.error?.code || 'unknown'}`);
  if (errorCode) {
    assert.equal(response.result.isError, true, `${name} must report a tool error`);
    assert.equal(JSON.parse(response.result.content[0].text).code, errorCode);
  } else {
    assert.notEqual(response.result.isError, true, `${name} must succeed: ${response.result.content?.[0]?.text || 'empty'}`);
    return response.result.structuredContent.data;
  }
}
const catalog = await mcp('tools/list', {});
assert.equal(catalog.result.tools.length, 6);
await mcp('tools/call', { name: 'search_recipes', arguments: {} }, undefined, 401);
await tool('search_recipes', {}, confidentialTokens.access_token);
const sources = [{ id: 'family-card', name: 'Family recipe card (test)', text: '1 cup lentils; simmer 25 min; salt to taste.', contribution: 'Original ingredients and timing.' }];
const idempotencyKey = randomUUID();
const draft = { title: 'Family lentil soup · test', originalLanguage: 'en', description: 'A comforting paprika lunch for two.', background: 'From our test [family card][family-card], with turmeric added at the table.', body: '## Ingredients\n- 1 cup lentils\n- Salt to taste\n\n## Method\nSimmer for 25 minutes. [Family card][family-card]', tags: ['soup'], sources, idempotencyKey };
// This stays far below the byte limit while exceeding the collection budget.
const malformed = await mcp('tools/call', { name: 'save_recipe', arguments: { ...draft, tags: Array(2_000).fill(0) } }, samTokens.access_token);
assert.equal(malformed.result?.isError, true, 'Oversized malformed collections return a tool error');
const malformedMessage = malformed.result.content.map(item => item.text || '').join('\n');
assert.match(malformedMessage, /more than the maximum of 1000 elements/, 'Reject before expanding per-element validation errors');
assert.ok(malformedMessage.length < 500, 'Collection rejection remains a bounded response');
// The rejected request must not consume the idempotency key or prevent a valid save.
const saved = await tool('save_recipe', draft, samTokens.access_token);
assert.equal(saved.version, 1, 'The corrected request creates only the first version');
console.log('PASS: Malformed large MCP collections are rejected; a corrected save still succeeds.');
const retry = await tool('save_recipe', draft, samTokens.access_token);
assert.deepEqual(retry, saved, 'Repeated save is idempotent');
const shared = await tool('get_recipe', { recipeId: saved.id, sourceIds: ['family-card'] }, alexTokens.access_token);
assert.equal(shared.recipe.authorName, 'Sam');
assert.equal(shared.recipe.sources[0].text, sources[0].text);
assert.equal(shared.currentVersion, 1);
assert.equal(shared.recipe.description, draft.description);
assert.equal(shared.recipe.background, draft.background);
assert.equal(shared.provenance.createdById, sam.member.userId);
assert.equal(shared.provenance.updatedById, sam.member.userId);
// Older agent requests send only the original fields. They must preserve both additions.
const legacyDraft = { title: draft.title, body: draft.body, tags: draft.tags, sources: draft.sources };
const revised = await tool('save_recipe', { ...legacyDraft, recipeId: saved.id, expectedVersion: 1, body: draft.body.replace('25 minutes', '30 minutes'), idempotencyKey: randomUUID() }, alexTokens.access_token);
assert.equal(revised.version, 2);
await tool('save_recipe', { ...draft, recipeId: saved.id, expectedVersion: 1, idempotencyKey: randomUUID() }, samTokens.access_token, 'version_conflict');
const noteInput = { recipeId: saved.id, body: 'A little thick; try more water next time. [Family card][family-card]', recipeVersion: 1, sourceIds: ['family-card'], cookedOn: '2026-11-30', idempotencyKey: randomUUID() };
const note = await tool('add_cooking_note', noteInput, samTokens.access_token);
assert.equal(note.authorName, 'Sam');
assert.equal((await tool('add_cooking_note', noteInput, samTokens.access_token)).id, note.id);
const latest = await tool('get_recipe', { recipeId: saved.id }, samTokens.access_token);
assert.equal(latest.currentVersion, 2); assert.equal(latest.notes.length, 1); assert.equal(latest.recipe.authorName, 'Alex');
assert.equal(latest.recipe.description, draft.description, 'Omitted description survives an older-client edit');
assert.equal(latest.recipe.background, draft.background, 'Omitted background survives an older-client edit');
assert.equal(latest.recipe.originalLanguage, 'en', 'Omitted language survives an older-client edit');
assert.equal(latest.provenance.createdById, sam.member.userId);
assert.equal(latest.provenance.createdByName, 'Sam');
assert.equal(latest.provenance.updatedById, alex.member.userId);
assert.equal(latest.provenance.updatedByName, 'Alex');
assert.equal(latest.provenance.createdAt, shared.provenance.createdAt);
assert.equal(latest.provenance.updatedAt, latest.recipe.createdAt, 'Adding a note does not change recipe edit provenance');
const history = await tool('get_recipe_history', { recipeId: saved.id }, samTokens.access_token);
assert.equal(history.versions.length, 2);
const original = await tool('get_recipe', { recipeId: saved.id, version: 1, sourceIds: ['family-card'] }, samTokens.access_token);
assert.equal(original.recipe.body, draft.body); assert.equal(original.recipe.sources[0].text, sources[0].text);
assert.equal(original.recipe.description, draft.description); assert.equal(original.recipe.background, draft.background);
assert.equal(original.recipe.authorName, 'Sam'); assert.equal(original.provenance.updatedByName, 'Alex');
const found = await tool('search_recipes', { query: 'lentil', tag: 'soup' }, alexTokens.access_token);
assert.ok(found.recipes.some(recipe => recipe.id === saved.id));
for (const query of ['paprika', 'turmeric']) {
  const matches = await tool('search_recipes', { query, tag: 'soup' }, alexTokens.access_token);
  const summary = matches.recipes.find(recipe => recipe.id === saved.id);
  assert.ok(summary, 'Description and background are searchable together with tags');
  assert.equal(summary.description, draft.description); assert.deepEqual(summary.provenance, latest.provenance);
  const otherTag = await tool('search_recipes', { query, tag: 'nonexistent-smoke-tag' }, alexTokens.access_token);
  assert.equal(otherTag.recipes.length, 0, 'Tag filtering combines with text search');
}
console.log('PASS: Original tool compatibility, descriptions/background, provenance, combined tag search, source history, notes, idempotent writes, and stale-write rejection.');

// Saved translations belong to one immutable recipe revision, never to its sources.
const translationInput = { recipeId: saved.id, recipeVersion: 2, locale: 'es', expectedTranslationRevision: 0, title: 'Sopa de lentejas de prueba', description: 'Una sopa de lentejas.', background: 'De la [tarjeta familiar][family-card].', body: '## Ingredientes\n- 1 taza de lentejas\n- Sal al gusto\n\nCocinar durante 30 minutos. [Tarjeta familiar][family-card]', idempotencyKey: randomUUID() };
const translated = await tool('save_recipe_translation', translationInput, samTokens.access_token);
assert.equal(translated.translationRevision, 1);
assert.deepEqual(await tool('save_recipe_translation', translationInput, samTokens.access_token), translated, 'Translation retry is idempotent');
const spanish = await tool('get_recipe', { recipeId: saved.id, locale: 'es', sourceIds: ['family-card'] }, alexTokens.access_token);
assert.equal(spanish.translationStatus, 'available'); assert.equal(spanish.translation.title, translationInput.title);
assert.equal(spanish.recipe.body, latest.recipe.body, 'Translation never replaces canonical recipe text');
assert.equal(spanish.recipe.sources[0].text, sources[0].text, 'Translation never rewrites original source text');
const missing = await tool('get_recipe', { recipeId: saved.id, locale: 'pt-BR' }, samTokens.access_token);
assert.equal(missing.translationStatus, 'missing'); assert.equal(missing.translation, null);
const correctedTranslation = { ...translationInput, expectedTranslationRevision: 1, description: 'Una corrección de prueba', idempotencyKey: randomUUID() };
assert.equal((await tool('save_recipe_translation', correctedTranslation, alexTokens.access_token)).translationRevision, 2);
await tool('save_recipe_translation', { ...translationInput, idempotencyKey: randomUUID() }, samTokens.access_token, 'translation_conflict');
const translationHistory = await tool('get_recipe_history', { recipeId: saved.id, translationFor: { version: 2, locale: 'es' } }, samTokens.access_token);
assert.equal(translationHistory.translations.length, 2);
const previousTranslation = await tool('get_recipe', { recipeId: saved.id, version: 2, locale: 'es', translationRevision: 1 }, samTokens.access_token);
assert.equal(previousTranslation.translation.description, translationInput.description);
assert.equal(previousTranslation.currentVersion, 2, 'Translation corrections never advance recipe revisions');

// Branch from version 1 although the base is already version 2; preserve source
// snapshots and origin-note links without copying the base journal.
const variantMarker = `altitude-${randomUUID()}`;
const variantDraft = { ...legacyDraft, title: `High altitude test ${variantMarker}`, body: `${draft.body}\n\nAt altitude simmer for 40 minutes. [Original cooking note](#note-${note.id})`, sources: sources.map(({ text: _text, ...source }) => source), variationOf: { recipeId: saved.id, version: 1 }, variationName: 'High altitude oven', idempotencyKey: randomUUID() };
const variant = await tool('save_recipe', variantDraft, alexTokens.access_token);
assert.equal(variant.version, 1); assert.notEqual(variant.id, saved.id);
const branched = await tool('get_recipe', { recipeId: variant.id, sourceIds: ['family-card'] }, samTokens.access_token);
assert.deepEqual(branched.derivedFrom, { recipeId: saved.id, version: 1 });
assert.equal(branched.family.defaultRecipeId, saved.id); assert.equal(branched.family.variations.length, 2);
assert.equal(branched.notes.length, 0, 'Forks do not copy the original cooking journal');
assert.equal(branched.recipe.sources[0].text, sources[0].text, 'Fork inherits source text from the selected historical snapshot');
assert.ok(branched.recipe.body.includes(`/recipes/${saved.id}#note-${note.id}`), 'Forked note links explicitly retain their original recipe context');
await tool('save_recipe', { ...legacyDraft, recipeId: saved.id, expectedVersion: 2, idempotencyKey: randomUUID() }, samTokens.access_token, 'scope_required');
const grouped = await tool('search_recipes', { query: variantMarker, groupByDish: true, locale: 'es' }, samTokens.access_token);
assert.equal(grouped.recipes.length, 1, 'A sibling-only match produces one grouped dish');
assert.ok(grouped.recipes[0].matchingVariations.some(item => item.id === variant.id));

const variantTranslation = { recipeId: variant.id, recipeVersion: 1, locale: 'pt-BR', expectedTranslationRevision: 0, title: 'Sopa em altitude', description: '', background: 'Da [receita da família][family-card].', body: 'Cozinhe 40 minutos em altitude. [Receita da família][family-card]', variationName: 'Forno em altitude', idempotencyKey: randomUUID() };
await tool('save_recipe_translation', variantTranslation, samTokens.access_token);
const portuguese = await tool('get_recipe', { recipeId: variant.id, locale: 'pt-BR' }, alexTokens.access_token);
assert.equal(portuguese.translation.variationName, 'Forno em altitude');
assert.equal(portuguese.family.variations.find(item => item.id === variant.id).translatedName, 'Forno em altitude');
const baseBody = `${latest.recipe.body}\n\nRest for 5 minutes.`;
const variantBody = `${branched.recipe.body}\n\nRest for 7 minutes at altitude.`;
const multiEdit = { ...legacyDraft, body: baseBody, recipeId: saved.id, expectedVersion: 2, confirmedScope: { recipeIds: [saved.id, variant.id] }, additionalUpdates: [{ title: branched.recipe.title, body: variantBody, tags: branched.recipe.tags, sources: branched.recipe.sources, recipeId: variant.id, expectedVersion: 1 }], idempotencyKey: randomUUID() };
const changed = await tool('save_recipe', multiEdit, samTokens.access_token);
assert.equal(changed.version, 3); assert.equal(changed.updates.length, 2);
assert.deepEqual(await tool('save_recipe', multiEdit, samTokens.access_token), changed, 'Atomic batch retry creates no duplicate revisions');
const changedBase = await tool('get_recipe', { recipeId: saved.id, locale: 'es' }, samTokens.access_token);
const changedVariant = await tool('get_recipe', { recipeId: variant.id, locale: 'pt-BR' }, alexTokens.access_token);
assert.equal(changedBase.recipe.body, baseBody); assert.equal(changedVariant.recipe.body, variantBody);
assert.equal(changedBase.translationStatus, 'stale'); assert.equal(changedBase.translation, null);
assert.equal(changedVariant.translationStatus, 'stale'); assert.equal(changedVariant.translation, null);
assert.equal(changedBase.notes.length, 1); assert.equal(changedVariant.notes.length, 0);
await tool('save_recipe', { ...multiEdit, expectedVersion: 3, idempotencyKey: randomUUID() }, samTokens.access_token, 'version_conflict');
assert.equal((await tool('get_recipe', { recipeId: saved.id }, samTokens.access_token)).currentVersion, 3, 'One stale target rolls the entire batch back');
assert.equal((await tool('get_recipe', { recipeId: saved.id, version: 2, locale: 'es' }, samTokens.access_token)).translation.translationRevision, 2, 'Older translations remain readable on their exact recipe version');
const browserTranslation = await jsonResponse(await fetch(`${origin}/api/recipes/${variant.id}?version=1&locale=pt-BR`, { headers: { cookie: sam.cookie() } }), 'Read translated browser recipe');
assert.equal(browserTranslation.translation.variationName, 'Forno em altitude');
const browserHistory = await jsonResponse(await fetch(`${origin}/api/recipes/${variant.id}/history?version=1&locale=pt-BR`, { headers: { cookie: sam.cookie() } }), 'Read browser translation history');
assert.equal(browserHistory.translations.length, 1);
const exported = await jsonResponse(await fetch(`${origin}/api/export`, { headers: { cookie: sam.cookie() } }), 'Export complete local household');
assert.equal(exported.schemaVersion, 2);
assert.ok(exported.families.some(family => family.defaultRecipeId === saved.id));
const exportedBase = exported.recipes.find(recipe => recipe.id === saved.id);
const exportedVariant = exported.recipes.find(recipe => recipe.id === variant.id);
assert.equal(exportedBase.translations.length, 2); assert.equal(exportedBase.notes.length, 1);
assert.equal(exportedVariant.translations.length, 1); assert.equal(exportedVariant.notes.length, 0);
assert.equal(exportedBase.versions[0].sources[0].text, sources[0].text);
const inaccessible = await fetch(`${origin}/api/recipes/${variant.id}?locale=pt-BR`, { headers: { cookie: outsider.cookie() } });
assert.equal(inaccessible.status, 403, 'Translations and family metadata remain household-private');
checked(await admin.from('app_grants').update({ can_write: false }).eq('household_id', householdId).eq('user_id', alex.member.userId).eq('client_id', registered.client_id), 'Restrict synthetic client to read-only');
await tool('save_recipe_translation', { ...variantTranslation, expectedTranslationRevision: 1, idempotencyKey: randomUUID() }, alexTokens.access_token, 'forbidden');
checked(await admin.from('app_grants').update({ can_write: true }).eq('household_id', householdId).eq('user_id', alex.member.userId).eq('client_id', registered.client_id), 'Restore synthetic client grant');
console.log('PASS: Six tools; exact-revision translations and corrections; historical source forks; explicit scoped atomic variation edits; localized labels; stale fallback; browser reads and translation write isolation.');

const refreshed = await jsonResponse(await fetch(discovery.token_endpoint, tokenRequest(publicClient, { grant_type: 'refresh_token', refresh_token: samTokens.refresh_token, resource: `${origin}/api/mcp` })), 'Refresh OAuth token');
await tool('get_recipe', { recipeId: saved.id }, refreshed.access_token);
async function resumeApproved(browser, oauthClient, expectedStatus = 200) {
  const verifier = randomBytes(32).toString('base64url');
  const authorization = new URL(discovery.authorization_endpoint);
  for (const [key, value] of Object.entries({ client_id: oauthClient.client_id, redirect_uri: callback, response_type: 'code', scope: 'openid email profile phone', code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', state: randomUUID(), resource: `${origin}/api/mcp` })) authorization.searchParams.set(key, value);
  const response = await fetch(authorization, { redirect: 'manual' });
  let location = response.headers.get('location');
  if (!location) { const data = await response.json().catch(() => null); location = data?.url || data?.redirect_url; }
  assert.ok(location, 'Existing consent starts a fresh authorization request');
  const id = new URL(location).searchParams.get('authorization_id'); assert.ok(id);
  const result = await jsonResponse(await fetch(`${origin}/api/oauth/consent?authorization_id=${encodeURIComponent(id)}`, { headers: { cookie: browser.cookie() } }), 'Resume exact OAuth client', expectedStatus);
  if (expectedStatus !== 200) { assert.equal(result.code, 'connection_revoked'); return; }
  assert.ok(result.redirect_url, 'Existing approved connection resumes without granting again');
  const code = new URL(result.redirect_url).searchParams.get('code'); assert.ok(code);
  const tokens = await jsonResponse(await fetch(discovery.token_endpoint, tokenRequest(oauthClient, { grant_type: 'authorization_code', redirect_uri: callback, code, code_verifier: verifier, resource: `${origin}/api/mcp` })), 'Exchange resumed code');
  await tool('search_recipes', {}, tokens.access_token);
}
await resumeApproved(sam, publicClient);
// Simulate a revoked app grant whose old provider consent still exists. Another
// client deliberately shares its callback and still has access: it must not help.
checked(await admin.from('app_grants').update({ revoked_at: new Date().toISOString() }).eq('household_id', householdId).eq('user_id', sam.member.userId).eq('client_id', publicClient.client_id), 'Revoke synthetic application grant only');
await resumeApproved(sam, publicClient, 409);
const stillRevoked = checked(await admin.from('app_grants').select('revoked_at').eq('household_id', householdId).eq('user_id', sam.member.userId).eq('client_id', publicClient.client_id).single(), 'Verify revoked grant');
assert.ok(stillRevoked.revoked_at, 'Resuming OAuth never restores a revoked grant');
console.log('PASS: Previously approved DCR reconnects; a revoked client cannot borrow another client’s identical callback or grant.');
const unauthorizedBrowser = await fetch(`${origin}/api/connections`, { headers: { cookie: outsider.cookie() } });
assert.equal(unauthorizedBrowser.status, 403, 'Uninvited user cannot access the book');
const csrf = await fetch(`${origin}/api/connections`, { method: 'POST', headers: { cookie: sam.cookie(), origin: 'https://unrelated.example', 'content-type': 'application/json' }, body: JSON.stringify({ clientId: publicClient.client_id, action: 'revoke' }) });
assert.equal(csrf.status, 403, 'Cross-origin browser writes blocked');
await jsonResponse(await fetch(`${origin}/api/connections`, { method: 'POST', headers: { cookie: sam.cookie(), origin, 'content-type': 'application/json' }, body: JSON.stringify({ clientId: publicClient.client_id, action: 'revoke' }) }), 'Revoke connection');
await mcp('tools/call', { name: 'get_recipe', arguments: { recipeId: saved.id } }, refreshed.access_token, 403);
await tool('get_recipe', { recipeId: saved.id }, confidentialTokens.access_token);
await jsonResponse(await fetch(`${origin}/api/connections`, { method: 'POST', headers: { cookie: sam.cookie(), origin, 'content-type': 'application/json' }, body: JSON.stringify({ clientId: confidentialClient.client_id, action: 'revoke' }) }), 'Revoke confidential connection');
await mcp('tools/call', { name: 'get_recipe', arguments: { recipeId: saved.id } }, confidentialTokens.access_token, 403);
await tool('get_recipe', { recipeId: saved.id }, alexTokens.access_token);
console.log('PASS: Token refresh, unauthorized user isolation, browser origin enforcement, and per-user immediate revocation.');
console.log('Local integration smoke complete. Synthetic browser credentials are in .private/local-smoke.json.');
