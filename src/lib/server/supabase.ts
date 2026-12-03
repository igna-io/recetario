import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { AppError } from './errors';

export function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new AppError(503, 'Private storage is not connected yet.', 'setup_required');
  return { url, key };
}

export async function cookieClient() {
  const { url, key } = supabaseConfig();
  const jar = await cookies();
  return createServerClient(url, key, { cookies: {
    getAll: () => jar.getAll(),
    setAll(values) {
      try { values.forEach(({ name, value, options }) => jar.set(name, value, options)); }
      catch { /* Server Components rely on proxy to refresh cookies. */ }
    },
  } });
}

export function tokenClient(token: string) {
  const { url, key } = supabaseConfig();
  return createClient(url, key, { accessToken: async () => token, auth: { persistSession: false, autoRefreshToken: false } });
}
