import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const mocks = vi.hoisted(() => ({ claims: vi.fn(), cookieClaims: vi.fn(), rpc: vi.fn() }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { getClaims: mocks.claims } }) }));
vi.mock('@/lib/server/supabase', () => ({
  supabaseConfig: () => ({ url: 'https://example.supabase.co', key: 'public' }),
  tokenClient: () => ({ rpc: mocks.rpc }),
  cookieClient: async () => ({ rpc: mocks.rpc, auth: { getClaims: mocks.cookieClaims } }),
}));
import { requireActor, requireAppSession } from '@/lib/server/auth';
import { appOrigin, assertSameOrigin, limitedJson, safeNext, safeOAuthRedirect, validateMcpClaims } from '@/lib/server/security';

const userId = '00000000-0000-4000-8000-000000000001';
const householdId = '00000000-0000-4000-8000-000000000002';
const claims = { sub: userId, iss: 'https://example.supabase.co/auth/v1', aud: 'https://cookbook.example/api/mcp', client_id: 'claude-client' };

beforeEach(() => {
  vi.clearAllMocks();
  process.env.APP_ORIGIN = 'https://cookbook.example'; delete process.env.MCP_CLIENT_IDS;
  mocks.claims.mockResolvedValue({ data: { claims }, error: null });
  mocks.cookieClaims.mockResolvedValue({ data: { claims: { sub: userId } }, error: null });
  mocks.rpc.mockResolvedValue({ data: { userId, householdId, name: 'Sam', clientId: 'claude-client' }, error: null });
});

describe('authentication boundaries', () => {
  it('resolves the authenticated actor and checks write permission in the database', async () => {
    const actor = await requireActor(new Request('https://cookbook.example/api/mcp', { headers: { authorization: 'Bearer private-token' } }), 'write');
    expect(actor.userId).toBe(userId); expect(actor.clientId).toBe('claude-client');
    expect(mocks.claims).toHaveBeenCalledWith('private-token');
    expect(mocks.rpc).toHaveBeenCalledWith('actor_context', { p_write: true });
    expect(() => requireAppSession(actor)).toThrow('Open the recipe book');
  });
  it('does not fall back to cookies for malformed bearer credentials', async () => {
    await expect(requireActor(new Request('https://cookbook.example/api/mcp', { headers: { authorization: 'Bearer bad token' } }))).rejects.toMatchObject({ status: 401 });
    expect(mocks.cookieClaims).not.toHaveBeenCalled();
  });
  it('rejects invalid signatures before querying household data', async () => {
    mocks.claims.mockResolvedValue({ data: null, error: { message: 'invalid signature' } });
    await expect(requireActor(new Request('https://cookbook.example/api/mcp', { headers: { authorization: 'Bearer wrong' } }))).rejects.toMatchObject({ status: 401 });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('rejects the ordinary Supabase audience and unregistered client claims', () => {
    expect(() => validateMcpClaims({ ...claims, aud: 'authenticated' }, 'https://example.supabase.co')).toThrow('not issued');
    process.env.MCP_CLIENT_IDS = 'chatgpt-client';
    expect(() => validateMcpClaims(claims, 'https://example.supabase.co')).toThrow('not registered');
  });
  it('rejects inactive memberships or revoked grants returned by RLS', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'forbidden' } });
    await expect(requireActor(new Request('https://cookbook.example/api/mcp', { headers: { authorization: 'Bearer revoked' } }))).rejects.toMatchObject({ status: 403 });
  });
  it('does not treat OAuth cookies as a direct browser session', async () => {
    mocks.cookieClaims.mockResolvedValue({ data: { claims }, error: null });
    await expect(requireActor()).rejects.toMatchObject({ code: 'app_session_required' });
  });
});

describe('redirects and request validation', () => {
  it('preserves a relative consent continuation and rejects open redirects', () => {
    expect(safeNext('/oauth/consent?authorization_id=abc')).toBe('/oauth/consent?authorization_id=abc');
    for (const url of ['https://evil.example', '//evil.example', '/\\evil.example', '/\n/evil.example']) expect(safeNext(url)).toBe('/');
  });
  it('requires a configured public origin instead of trusting the request host', () => {
    process.env.APP_ORIGIN = 'https://cookbook.example/path'; expect(() => appOrigin()).toThrow('not configured');
    process.env.APP_ORIGIN = 'http://127.0.0.1:3050'; expect(appOrigin()).toBe('http://127.0.0.1:3050');
  });
  it('rejects cross-origin or origin-less browser writes', () => {
    expect(() => assertSameOrigin(new Request('https://cookbook.example/api/connections', { headers: { origin: 'https://evil.example' } }))).toThrow('recipe book');
    expect(() => assertSameOrigin(new Request('https://cookbook.example/api/connections'))).toThrow('recipe book');
    expect(() => assertSameOrigin(new Request('https://cookbook.example/api/connections', { headers: { origin: 'https://cookbook.example' } }))).not.toThrow();
  });
  it('matches exact registered callback paths and permits only OAuth response fields', () => {
    const callbacks = ['https://claude.ai/api/mcp/auth_callback'];
    expect(safeOAuthRedirect(`${callbacks[0]}?code=secret&state=test`, callbacks)).toContain('state=test');
    for (const redirect of ['https://evil.example/api/mcp/auth_callback?code=x', `${callbacks[0]}/other?code=x`, `${callbacks[0]}?code=x&next=https://evil.example`, `${callbacks[0]}?code=x&code=y`, `${callbacks[0]}#token`]) expect(() => safeOAuthRedirect(redirect, callbacks)).toThrow('not registered');
  });
  it('bounds streamed JSON even without a Content-Length header', async () => {
    const request = new Request('https://cookbook.example', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ body: 'x'.repeat(100) }) });
    await expect(limitedJson(request, 30)).rejects.toMatchObject({ status: 413 });
  });
});
