import 'server-only';
import { ZodError } from 'zod';
import { AppError } from './errors';

export async function jsonBody(request: Request): Promise<unknown> {
  const maxBytes = 1024 * 1024;
  if (!request.headers.get('content-type')?.includes('application/json')) throw new AppError(415, 'Send JSON content.');
  const reader = request.body?.getReader();
  if (!reader) throw new AppError(400, 'A request body is required.');
  const chunks: Uint8Array[] = []; let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) throw new AppError(413, 'This entry is too large. Please shorten the saved source text.');
      chunks.push(value);
    }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { throw new AppError(400, 'The request body is not valid JSON.'); }
  } finally { void reader.cancel().catch(() => {}); }
}
export async function apiResponse(action: () => Promise<unknown>): Promise<Response> {
  try { return Response.json(await action(), { headers: { 'Cache-Control': 'private, no-store' } }); }
  catch (error) {
    if (error instanceof ZodError) return Response.json({ error: error.issues.map(issue => `${issue.path.join('.') || 'Request'}: ${issue.message}`).join('; '), code: 'invalid_request' }, { status: 400 });
    if (error instanceof AppError) return Response.json({ error: error.message, code: error.code }, { status: error.status });
    console.error('cookbook.request', error instanceof Error ? error.name : 'unknown');
    return Response.json({ error: 'Something went wrong. Please try again.', code: 'internal_error' }, { status: 500 });
  }
}
