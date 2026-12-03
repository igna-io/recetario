import { z } from 'zod';
import { requireActor, requireAppSession, assertSameOrigin } from '@/lib/server/auth';
import { appOrigin, isAllowedClient, limitedJson } from '@/lib/server/security';
import { databaseError } from '@/lib/server/errors';
import { authFailure, privateHeaders } from '@/lib/server/auth-http';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const actor = await requireActor(); requireAppSession(actor);
    const grants = await actor.supabase.from('app_grants').select('client_id,can_read,can_write,revoked_at').eq('household_id', actor.householdId).eq('user_id', actor.userId);
    databaseError(grants.error);
    const ownGrants = new Map((grants.data || []).map(grant => [grant.client_id, grant]));
    const clients = ownGrants.size
      ? await actor.supabase.from('oauth_clients').select('client_id,name').eq('active', true).in('client_id', [...ownGrants.keys()]).order('name')
      : { data: [], error: null };
    databaseError(clients.error);
    const connections = (clients.data || []).filter(client => isAllowedClient(client.client_id) && ownGrants.has(client.client_id)).map(client => {
      const grant = ownGrants.get(client.client_id)!;
      const revoked = Boolean(grant.revoked_at);
      return { clientId: client.client_id, name: client.name, canRead: !revoked && grant.can_read, canWrite: !revoked && grant.can_write, revoked };
    });
    return Response.json({ mcpUrl: `${appOrigin()}/api/mcp`, connections }, { headers: privateHeaders });
  } catch (error) { return authFailure(error); }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request); requireAppSession(actor);
    const body = z.strictObject({ clientId: z.string().min(1).max(500), action: z.literal('revoke') }).parse(await limitedJson(request));
    const { error } = await actor.supabase.rpc('set_app_grant', { p_client: body.clientId, p_can_read: false, p_can_write: false, p_revoke: true });
    databaseError(error);
    // The database grant is the immediate access boundary, even if the provider is unavailable.
    const revoked = await actor.supabase.auth.oauth.revokeGrant({ clientId: body.clientId });
    if (revoked.error) console.warn('cookbook.oauth_revoke', { code: revoked.error.code || 'provider_unavailable' });
    return Response.json({ revoked: true }, { headers: privateHeaders });
  } catch (error) { return authFailure(error); }
}
