import { describe, expect, it } from 'vitest';
import { oauthClientRows } from '../scripts/lib/oauth-admin.mjs';
import { tokenRequest } from '../scripts/lib/oauth-smoke.mjs';
describe('OAuth registration response compatibility', () => {
  const client = { client_id: 'registered-client', client_name: 'recetario:Claude' };
  it('retains existing clients from documented and array-spread SDK responses', () => {
    expect(oauthClientRows({ clients: [client], total: 1 })).toEqual([client]);
    expect(oauthClientRows({ 0: client, nextPage: null, lastPage: 1, total: 1 })).toEqual([client]);
    expect(oauthClientRows([client])).toEqual([client]);
  });
  it('recognizes an empty array-spread response and rejects unknown shapes before registering', () => {
    expect(oauthClientRows({ nextPage: null, lastPage: 1, total: 0 })).toEqual([]);
    expect(() => oauthClientRows({ unexpected: [client] })).toThrow('Unrecognized');
  });
});

describe('provider-issued client authentication', () => {
  it('sends no secret for public clients and uses the advertised secret method for confidential clients', () => {
    const publicRequest = tokenRequest({ client_id: 'public', token_endpoint_auth_method: 'none' }, { grant_type: 'authorization_code' });
    expect(publicRequest.body.get('client_id')).toBe('public'); expect(publicRequest.body.has('client_secret')).toBe(false);
    const post = tokenRequest({ client_id: 'private', client_secret: 'test-secret', token_endpoint_auth_method: 'client_secret_post' }, { grant_type: 'authorization_code' });
    expect(post.body.get('client_secret')).toBe('test-secret');
    const basic = tokenRequest({ client_id: 'private', client_secret: 'test-secret', token_endpoint_auth_method: 'client_secret_basic' }, { grant_type: 'refresh_token' });
    expect(basic.headers.authorization).toBe(`Basic ${Buffer.from('private:test-secret').toString('base64')}`);
    expect(basic.body.has('client_secret')).toBe(false); expect(basic.body.has('client_id')).toBe(false);
  });
});
