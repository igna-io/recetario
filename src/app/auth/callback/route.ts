import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { cookieClient } from '@/lib/server/supabase';
import { appOrigin } from '@/lib/server/security';
export async function GET(request: Request) {
  const url = new URL(request.url);
  const client = await cookieClient();
  const code = url.searchParams.get('code'), hash = url.searchParams.get('token_hash'), type = url.searchParams.get('type');
  let failed = true;
  if (code) {
    const { error } = await client.auth.exchangeCodeForSession(code); failed = Boolean(error);
  } else if (hash && (type === 'invite' || type === 'recovery')) {
    const { error } = await client.auth.verifyOtp({ token_hash: hash, type: type as EmailOtpType }); failed = Boolean(error);
  }
  const response = NextResponse.redirect(new URL(failed ? '/login?error=expired' : '/auth/password', appOrigin()));
  response.headers.set('Cache-Control', 'private, no-store'); response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}
