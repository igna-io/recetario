import assert from 'node:assert/strict';

export async function registerDynamicClient(discovery, redirectUri, name, authentication = 'none') {
  assert.ok(discovery.registration_endpoint, 'OAuth discovery must advertise dynamic registration.');
  const response = await fetch(discovery.registration_endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_name: name, redirect_uris: [redirectUri], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: authentication, scope: 'openid email profile phone' }),
  });
  const data = await response.json().catch(() => null);
  assert.ok(response.ok && typeof data?.client_id === 'string', `Anonymous dynamic registration failed (HTTP ${response.status}).`);
  assert.equal(data.token_endpoint_auth_method, authentication, 'Provider must honor requested token authentication.');
  if (authentication !== 'none') assert.ok(data.client_secret, 'Provider-generated client secret required.');
  return data;
}

export function tokenRequest(client, fields) {
  /** @type {Record<string, string>} */
  const headers = { 'content-type': 'application/x-www-form-urlencoded' };
  const body = new URLSearchParams(fields);
  const method = client.token_endpoint_auth_method || 'none';
  if (method === 'client_secret_basic') {
    assert.ok(client.client_secret, 'Registered client secret required.');
    headers.authorization = `Basic ${Buffer.from(`${encodeURIComponent(client.client_id)}:${encodeURIComponent(client.client_secret)}`).toString('base64')}`;
  } else {
    body.set('client_id', client.client_id);
    if (method === 'client_secret_post') {
      assert.ok(client.client_secret, 'Registered client secret required.');
      body.set('client_secret', client.client_secret);
    } else assert.equal(method, 'none', 'Unsupported token endpoint authentication method.');
  }
  return { method: 'POST', headers, body };
}
