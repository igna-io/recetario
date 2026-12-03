import { ZodError } from 'zod';
import { AppError } from './errors';
export const privateHeaders = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' };
export function authFailure(error: unknown) {
  const safe = error instanceof AppError ? error : error instanceof ZodError ? new AppError(400, 'Check the connection request and try again.', 'invalid_request') : new AppError(500, 'The connection could not be completed. Please try again.', 'connection_failed');
  return Response.json({ error: safe.message, code: safe.code }, { status: safe.status, headers: privateHeaders });
}
