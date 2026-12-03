import { cookieClient } from '@/lib/server/supabase';
import { assertSameOrigin } from '@/lib/server/auth';
import { AppError } from '@/lib/server/errors';
import { authFailure, privateHeaders } from '@/lib/server/auth-http';
export async function POST(request: Request) {
  try {
    if (request.headers.has('authorization')) throw new AppError(403, 'Sign out from the recipe book.', 'app_session_required');
    assertSameOrigin(request);
    const client = await cookieClient(); await client.auth.signOut({ scope: 'local' });
    return Response.json({ signedOut: true }, { headers: privateHeaders });
  } catch (error) { return authFailure(error); }
}
