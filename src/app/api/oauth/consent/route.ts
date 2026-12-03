import { z } from 'zod';
import { requireActor, requireAppSession, assertSameOrigin } from '@/lib/server/auth';
import { AppError, databaseError } from '@/lib/server/errors';
import { appOrigin, isAllowedClient, limitedJson, safeOAuthRedirect } from '@/lib/server/security';
import { authFailure, privateHeaders } from '@/lib/server/auth-http';
import type { ActorContext } from '@/lib/contracts';
export const dynamic = 'force-dynamic';
const authorizationId = z.string().min(1).max(500);
const decision = z.strictObject({ authorizationId, approve: z.boolean(), canWrite: z.boolean() });
type AuthorizationClient = { client_id: string; name: string; audience: string; redirect_uri: string; redirect_uris: string[]; active: boolean };

async function resolveAuthorization(actor: ActorContext, id: string, register = false): Promise<AuthorizationClient> {
  // Resolve the exact provider authorization before getAuthorizationDetails can consume it.
  // Only an explicit approval registers a DCR client; discovery and denial never grant access.
  const { data, error } = await actor.supabase.rpc('resolve_oauth_authorization', { p_authorization_id: id, p_register: register });
  databaseError(error);
  if (!data?.client_id || !data.active || !isAllowedClient(data.client_id) || data.audience !== `${appOrigin()}/api/mcp`) throw new AppError(403, 'This connection is not available for your recipe book.', 'forbidden');
  safeOAuthRedirect(data.redirect_uri, data.redirect_uris, false);
  return data;
}

function validateDetails(details: { authorization_id: string; redirect_uri: string; client: { id: string }; user: { id: string } }, id: string, actor: ActorContext, client: AuthorizationClient) {
  if (details.client.id !== client.client_id || details.authorization_id !== id || details.user.id !== actor.userId) throw new AppError(403, 'This connection is not registered for your account.', 'forbidden');
  safeOAuthRedirect(details.redirect_uri, [client.redirect_uri], false);
}

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request); requireAppSession(actor);
    const id = authorizationId.parse(new URL(request.url).searchParams.get('authorization_id'));
    const client = await resolveAuthorization(actor, id);
    const { data, error } = await actor.supabase.auth.oauth.getAuthorizationDetails(id);
    if (error || !data) throw new AppError(400, 'This connection request expired. Start again from your chat app.', 'expired_authorization');
    if ('redirect_url' in data) {
      // Supabase can consume previously approved requests here. Never recreate a revoked grant.
      const redirect = safeOAuthRedirect(data.redirect_url, [client.redirect_uri]);
      const [registered, grant] = await Promise.all([
        actor.supabase.from('oauth_clients').select('client_id').eq('client_id', client.client_id).eq('active', true).maybeSingle(),
        actor.supabase.from('app_grants').select('client_id,can_read,revoked_at').eq('household_id', actor.householdId).eq('user_id', actor.userId).eq('client_id', client.client_id).maybeSingle(),
      ]);
      databaseError(registered.error); databaseError(grant.error);
      if (!registered.data || !grant.data?.can_read || grant.data.revoked_at) {
        throw new AppError(409, 'Access was revoked. Revoke this connection in the book’s Connections page, then reconnect from your chat app.', 'connection_revoked');
      }
      return Response.json({ redirect_url: redirect }, { headers: privateHeaders });
    }
    validateDetails(data, id, actor, client);
    return Response.json({ client: client.name, name: actor.name, redirectHost: new URL(client.redirect_uri).host }, { headers: privateHeaders });
  } catch (error) { return authFailure(error); }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request); requireAppSession(actor);
    const body = decision.parse(await limitedJson(request));
    const client = await resolveAuthorization(actor, body.authorizationId);
    const { data, error } = await actor.supabase.auth.oauth.getAuthorizationDetails(body.authorizationId);
    if (error || !data || 'redirect_url' in data) throw new AppError(409, 'Restart the connection from your chat app.', 'expired_authorization');
    validateDetails(data, body.authorizationId, actor, client);
    if (body.approve) {
      const registered = await resolveAuthorization(actor, body.authorizationId, true);
      if (registered.client_id !== client.client_id || registered.redirect_uri !== client.redirect_uri) throw new AppError(409, 'The connection changed. Start again from your chat app.', 'authorization_changed');
      const grant = await actor.supabase.rpc('set_app_grant', { p_client: registered.client_id, p_can_read: true, p_can_write: body.canWrite, p_revoke: false });
      databaseError(grant.error);
    }
    const result = body.approve
      ? await actor.supabase.auth.oauth.approveAuthorization(body.authorizationId, { skipBrowserRedirect: true })
      : await actor.supabase.auth.oauth.denyAuthorization(body.authorizationId, { skipBrowserRedirect: true });
    if (result.error || !result.data) throw new AppError(400, 'The connection could not be completed. Start again from your chat app.', 'authorization_failed');
    return Response.json({ redirect_url: safeOAuthRedirect(result.data.redirect_url, [client.redirect_uri]) }, { headers: privateHeaders });
  } catch (error) { return authFailure(error); }
}
