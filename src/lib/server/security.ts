import { AppError } from './errors';

export function appOrigin() {
  const raw = process.env.APP_ORIGIN;
  if (!raw) throw new AppError(503, 'The book is not connected yet.', 'setup_required');
  let url: URL;
  try { url = new URL(raw); } catch { throw new AppError(503, 'The book address is not configured.', 'setup_required'); }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash || (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))) {
    throw new AppError(503, 'The book address is not configured.', 'setup_required');
  }
  return url.origin;
}

export function safeNext(raw?: string | null) {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || /[\\\r\n]/.test(raw)) return '/';
  try { return new URL(raw, 'https://cookbook.invalid').origin === 'https://cookbook.invalid' ? raw : '/'; } catch { return '/'; }
}

export function isAllowedClient(clientId: string) {
  const configured = (process.env.MCP_CLIENT_IDS || '').split(',').map(value => value.trim()).filter(Boolean);
  return configured.length === 0 || configured.includes(clientId);
}

export function validateMcpClaims(claims: Record<string, unknown>, supabaseUrl: string) {
  const expectedAudience = `${appOrigin()}/api/mcp`;
  if (claims.iss !== `${supabaseUrl.replace(/\/$/, '')}/auth/v1` || !(Array.isArray(claims.aud) ? claims.aud.includes(expectedAudience) : claims.aud === expectedAudience)) {
    throw new AppError(401, 'This token was not issued for your recipe book.', 'unauthorized');
  }
  if (typeof claims.client_id !== 'string' || !claims.client_id || !isAllowedClient(claims.client_id)) {
    throw new AppError(403, 'This agent connection is not registered.', 'forbidden');
  }
  return claims.client_id;
}

export function assertSameOrigin(request: Request) {
  if (/^Bearer\s+[^\s]+$/i.test(request.headers.get('authorization') || '')) return;
  if (request.headers.get('origin') !== appOrigin()) throw new AppError(403, 'Open this action from your recipe book.', 'origin_mismatch');
}

export function safeOAuthRedirect(raw: string, callbacks: string[], completed = true) {
  let actual: URL;
  try { actual = new URL(raw); } catch { throw new AppError(400, 'The connection returned an invalid callback.', 'invalid_callback'); }
  if (actual.username || actual.password || actual.hash) throw new AppError(400, 'The callback is not registered.', 'invalid_callback');
  const responseKeys = new Set(['code', 'state', 'error', 'error_description', 'error_uri', 'iss']);
  const matches = callbacks.some(rawCallback => {
    let callback: URL;
    try { callback = new URL(rawCallback); } catch { return false; }
    if (actual.origin !== callback.origin || actual.pathname !== callback.pathname || (!completed && actual.href !== callback.href)) return false;
    for (const key of new Set(callback.searchParams.keys())) {
      if (JSON.stringify(actual.searchParams.getAll(key)) !== JSON.stringify(callback.searchParams.getAll(key))) return false;
    }
    for (const key of actual.searchParams.keys()) {
      if (!callback.searchParams.has(key) && (!completed || !responseKeys.has(key) || actual.searchParams.getAll(key).length !== 1)) return false;
    }
    return true;
  });
  if (!matches) throw new AppError(400, 'The callback is not registered.', 'invalid_callback');
  return actual.href;
}

export async function limitedJson(request: Request, limit = 16_384): Promise<unknown> {
  if (!request.headers.get('content-type')?.includes('application/json')) throw new AppError(415, 'Send a JSON request.', 'invalid_request');
  if (Number(request.headers.get('content-length') || 0) > limit) throw new AppError(413, 'The request is too large.', 'request_too_large');
  const reader = request.body?.getReader();
  if (!reader) throw new AppError(400, 'The request is empty.', 'invalid_request');
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new AppError(413, 'The request is too large.', 'request_too_large');
      chunks.push(value);
    }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new AppError(400, 'Send valid JSON.', 'invalid_request'); }
  } finally { void reader.cancel().catch(() => {}); }
}
