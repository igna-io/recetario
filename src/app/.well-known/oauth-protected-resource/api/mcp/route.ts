import { appOrigin } from '@/lib/server/security';
import { supabaseConfig } from '@/lib/server/supabase';
import { authFailure } from '@/lib/server/auth-http';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const { url } = supabaseConfig();
    return Response.json({ resource: `${appOrigin()}/api/mcp`, authorization_servers: [`${url.replace(/\/$/, '')}/auth/v1`], scopes_supported: ['openid'], bearer_methods_supported: ['header'], resource_name: 'C & I Cookbook' }, { headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } });
  } catch (error) { return authFailure(error); }
}
