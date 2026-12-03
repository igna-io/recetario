import 'server-only';
import { createClient } from '@supabase/supabase-js';
import type { ActorContext } from '@/lib/contracts';
import { cookieClient, tokenClient, supabaseConfig } from './supabase';
import { AppError, databaseError } from './errors';
import { validateMcpClaims } from './security';
export { assertSameOrigin } from './security';
export type { ActorContext } from '@/lib/contracts';

export async function requireActor(request?: Request, permission: 'read' | 'write' = 'read'): Promise<ActorContext> {
  const authorization = request?.headers.get('authorization');
  const bearer = authorization?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
  if (authorization && !bearer) throw new AppError(401, 'A valid bearer token is required.', 'unauthorized');
  const supabase = bearer ? tokenClient(bearer) : await cookieClient();
  let clientId: string | undefined;
  if (bearer) {
    const { url, key } = supabaseConfig();
    const verifier = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await verifier.auth.getClaims(bearer);
    if (error || !data?.claims) throw new AppError(401, 'Reconnect your account to continue.', 'unauthorized');
    clientId = validateMcpClaims(data.claims, url);
  } else {
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims) throw new AppError(401, 'Sign in to open your recipe book.', 'unauthorized');
    if (data.claims.client_id) throw new AppError(403, 'Sign in directly to use the website.', 'app_session_required');
  }
  const { data, error } = await supabase.rpc('actor_context', { p_write: permission === 'write' });
  databaseError(error);
  if (!data?.userId || !data.householdId || (clientId && data.clientId !== clientId)) throw new AppError(403, 'An active household invitation and connection are required.', 'forbidden');
  return { supabase, userId: data.userId, householdId: data.householdId, name: data.name, ...(clientId ? { clientId } : {}) };
}

export function requireAppSession(actor: ActorContext) {
  if (actor.clientId) throw new AppError(403, 'Open the recipe book to manage your account.', 'app_session_required');
}
