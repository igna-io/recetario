import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const mocks = vi.hoisted(() => ({ actor: vi.fn(), rpc: vi.fn(), from: vi.fn(), details: vi.fn(), approve: vi.fn(), deny: vi.fn() }));
vi.mock('@/lib/server/auth', async () => {
  const security = await import('@/lib/server/security');
  return { requireActor: mocks.actor, requireAppSession: () => {}, assertSameOrigin: security.assertSameOrigin };
});
import { GET, POST } from '@/app/api/oauth/consent/route';

const authorizationId = 'pending-authorization';
const callback = 'https://chatgpt.com/connector_platform_oauth_redirect';
const userId = '00000000-0000-4000-8000-000000000001';
const householdId = '00000000-0000-4000-8000-000000000002';
const clientId = 'dynamically-registered-client';
const resolved = { client_id: clientId, name: 'ChatGPT', audience: 'https://cookbook.example/api/mcp', redirect_uri: callback, redirect_uris: [callback], active: true };
const grantRows: Array<Record<string, unknown>> = [];
const clientRows: Array<Record<string, unknown>> = [];
const queries: Array<{ table: string; filters: Array<[string, unknown]> }> = [];
const order: string[] = [];

function request(method = 'GET', approve = true, origin = 'https://cookbook.example') {
  return new Request(`https://cookbook.example/api/oauth/consent?authorization_id=${authorizationId}`, method === 'GET' ? {} : { method, headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ authorizationId, approve, canWrite: true }) });
}
beforeEach(() => {
  vi.clearAllMocks(); process.env.APP_ORIGIN = 'https://cookbook.example'; delete process.env.MCP_CLIENT_IDS;
  grantRows.length = 0; clientRows.length = 0; queries.length = 0; order.length = 0;
  mocks.actor.mockResolvedValue({ userId, householdId, name: 'Sam', supabase: { rpc: mocks.rpc, from: mocks.from, auth: { oauth: { getAuthorizationDetails: mocks.details, approveAuthorization: mocks.approve, denyAuthorization: mocks.deny } } } });
  mocks.rpc.mockImplementation(async (name, input) => {
    order.push(`${name}:${input.p_register ?? ''}`);
    return { data: name === 'resolve_oauth_authorization' ? resolved : { canRead: true, canWrite: true }, error: null };
  });
  mocks.details.mockImplementation(async () => {
    order.push('provider-details');
    return { data: { authorization_id: authorizationId, redirect_uri: callback, client: { id: clientId, name: 'ChatGPT' }, user: { id: userId }, scope: 'openid email profile phone' }, error: null };
  });
  mocks.approve.mockResolvedValue({ data: { redirect_url: `${callback}?code=test-code&state=test-state` }, error: null });
  mocks.deny.mockResolvedValue({ data: { redirect_url: `${callback}?error=access_denied&state=test-state` }, error: null });
  mocks.from.mockImplementation(table => {
    const query = { table, filters: [] as Array<[string, unknown]> }; queries.push(query);
    const builder = {
      select: () => builder,
      eq: (name: string, value: unknown) => { query.filters.push([name, value]); return builder; },
      maybeSingle: async () => ({ data: (table === 'app_grants' ? grantRows : clientRows).find(row => query.filters.every(([key, value]) => row[key] === value)) || null, error: null }),
    };
    return builder;
  });
});

describe('dynamic OAuth consent', () => {
  it('previews a new DCR client without registering it or granting permissions', async () => {
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ client: 'ChatGPT', name: 'Sam', redirectHost: 'chatgpt.com' });
    expect(mocks.rpc.mock.calls).toEqual([['resolve_oauth_authorization', { p_authorization_id: authorizationId, p_register: false }]]);
    expect(order).toEqual(['resolve_oauth_authorization:false', 'provider-details']);
  });
  it('registers authoritative client metadata only after explicit approval, then grants access', async () => {
    const response = await POST(request('POST'));
    expect(response.status).toBe(200);
    expect(order).toEqual(['resolve_oauth_authorization:false', 'provider-details', 'resolve_oauth_authorization:true', 'set_app_grant:']);
    expect(mocks.rpc).toHaveBeenLastCalledWith('set_app_grant', { p_client: clientId, p_can_read: true, p_can_write: true, p_revoke: false });
    expect(mocks.approve).toHaveBeenCalledWith(authorizationId, { skipBrowserRedirect: true });
  });
  it('does not register or grant a client when the user denies the request', async () => {
    const response = await POST(request('POST', false));
    expect(response.status).toBe(200); expect(mocks.deny).toHaveBeenCalledOnce();
    expect(mocks.rpc).toHaveBeenCalledTimes(1); expect(mocks.approve).not.toHaveBeenCalled();
  });
  it('binds reconnect to the exact authorization client even when another active grant shares its callback', async () => {
    mocks.details.mockResolvedValue({ data: { redirect_url: `${callback}?code=test-code` }, error: null });
    clientRows.push({ client_id: clientId, active: true }, { client_id: 'other-client', active: true });
    grantRows.push({ household_id: householdId, user_id: userId, client_id: clientId, can_read: true, revoked_at: '2026-11-30' }, { household_id: householdId, user_id: userId, client_id: 'other-client', can_read: true, revoked_at: null });
    const response = await GET(request());
    expect(response.status).toBe(409); expect((await response.json()).code).toBe('connection_revoked');
    expect(queries.find(query => query.table === 'app_grants')?.filters).toContainEqual(['client_id', clientId]);
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
  it('resumes an already approved client only with its own active registry entry and grant', async () => {
    mocks.details.mockResolvedValue({ data: { redirect_url: `${callback}?code=test-code` }, error: null });
    clientRows.push({ client_id: clientId, active: true });
    grantRows.push({ household_id: householdId, user_id: userId, client_id: clientId, can_read: true, revoked_at: null });
    const response = await GET(request());
    expect(response.status).toBe(200); expect((await response.json()).redirect_url).toBe(`${callback}?code=test-code`);
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
  it('rejects a different user or callback returned by the provider before granting access', async () => {
    mocks.details.mockResolvedValue({ data: { authorization_id: authorizationId, redirect_uri: callback, client: { id: clientId }, user: { id: 'another-user' } }, error: null });
    expect((await POST(request('POST'))).status).toBe(403);
    expect(mocks.rpc).toHaveBeenCalledTimes(1); expect(mocks.approve).not.toHaveBeenCalled();
  });
  it('rejects wrong audiences and disabled clients before consuming provider authorization', async () => {
    mocks.rpc.mockResolvedValue({ data: { ...resolved, audience: 'https://unrelated.example/api/mcp' }, error: null });
    expect((await GET(request())).status).toBe(403); expect(mocks.details).not.toHaveBeenCalled();
    mocks.rpc.mockResolvedValue({ data: { ...resolved, active: false }, error: null });
    expect((await GET(request())).status).toBe(403); expect(mocks.details).not.toHaveBeenCalled();
  });
  it('rejects cross-origin approval before any authorization lookup', async () => {
    expect((await POST(request('POST', true, 'https://unrelated.example'))).status).toBe(403);
    expect(mocks.actor).not.toHaveBeenCalled(); expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
