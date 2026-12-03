import { createClient } from '@supabase/supabase-js';
import { mkdir, writeFile, chmod } from 'node:fs/promises';
import { resolve } from 'node:path';
import { oauthClientRows } from './lib/oauth-admin.mjs';
import { instanceOrigin } from './lib/provisioning.mjs';
import { registrationAudience, assertExistingRegistration } from './lib/oauth-registration.mjs';

// Set MCP_CLIENT_NAME and MCP_REDIRECT_URIS (JSON array) in a private env file.
// Each connector registration can be rerun without changing its client identity.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const origin = instanceOrigin(process.env.APP_ORIGIN);
const name = process.env.MCP_CLIENT_NAME;
if (!url || !key || !origin || !name || !process.env.MCP_REDIRECT_URIS) throw new Error('Set Supabase URL/admin key, APP_ORIGIN, MCP_CLIENT_NAME and MCP_REDIRECT_URIS in a private env file.');
let callbacks;
try { callbacks = JSON.parse(process.env.MCP_REDIRECT_URIS); } catch { throw new Error('MCP_REDIRECT_URIS must be a JSON array of exact callback URLs.'); }
if (!Array.isArray(callbacks) || !callbacks.length || callbacks.some(value => {
  try {
    const parsed = new URL(value);
    return typeof value !== 'string' || parsed.username || parsed.password || parsed.hash || (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)));
  } catch { return true; }
})) throw new Error('Use exact HTTPS callbacks (HTTP allowed only for local development).');
const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
function checked(result, action) {
  if (result.error) throw new Error(`${action} failed (${result.error.code || result.error.status || 'unknown'}).`);
  return result.data;
}
const settings = checked(await client.from('cookbook_settings').select('mcp_audience').eq('singleton', true).maybeSingle(), 'Read canonical MCP resource');
const audience = registrationAudience(settings, origin);
const clients = [];
for (let page = 1; ; page++) {
  const data = checked(await client.auth.admin.oauth.listClients({ page, perPage: 100 }), 'List OAuth clients');
  const rows = oauthClientRows(data);
  clients.push(...rows);
  if (rows.length < 100) break;
}
const clientName = `recetario:${name}`;
const existing = clients.filter(item => item.client_name === clientName);
if (existing.length > 1) throw new Error('Several OAuth clients share this name; resolve them before registering.');
const applicationClient = existing[0]
  ? checked(await client.from('oauth_clients').select('client_id,audience,active').eq('client_id', existing[0].client_id).maybeSingle(), 'Read application client')
  : null;
assertExistingRegistration(applicationClient, audience);
const registered = existing[0]
  ? checked(await client.auth.admin.oauth.updateClient(existing[0].client_id, { redirect_uris: callbacks, token_endpoint_auth_method: 'none' }), 'Update OAuth client')
  : checked(await client.auth.admin.oauth.createClient({ client_name: clientName, redirect_uris: callbacks, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', scope: 'openid' }), 'Create OAuth client');
if (applicationClient) {
  checked(await client.from('oauth_clients').update({ name, redirect_uris: callbacks }).eq('client_id', registered.client_id), 'Update application client');
} else {
  checked(await client.from('oauth_clients').insert({ client_id: registered.client_id, name, audience, redirect_uris: callbacks, active: true }), 'Register application client');
}
const directory = resolve('.private'); await mkdir(directory, { recursive: true, mode: 0o700 }); await chmod(directory, 0o700);
const output = resolve(directory, `mcp-${name.toLowerCase().replace(/[^a-z0-9-]/g, '-')}.json`);
await writeFile(output, JSON.stringify({ name, mcpUrl: audience, clientId: registered.client_id, authentication: 'OAuth', clientType: 'public', tokenEndpointAuthMethod: 'none', redirectUris: callbacks }, null, 2) + '\n', { mode: 0o600 }); await chmod(output, 0o600);
console.log('Registered OAuth client. Connection details saved in .private/.');
