import { bookName } from '@/lib/branding';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { cookieClient } from '@/lib/server/supabase';
import { safeNext } from '@/lib/server/security';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
export const dynamic = 'force-dynamic';

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const params = await searchParams;
  const destination = safeNext(params.next);
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY));
  async function signIn(form: FormData) {
    'use server';
    const client = await cookieClient();
    const { error } = await client.auth.signInWithPassword({ email: String(form.get('email') || '').trim(), password: String(form.get('password') || '') });
    if (error) redirect(`/login?error=invalid&next=${encodeURIComponent(destination)}`);
    redirect(destination);
  }
  return <main className="auth-shell stack">
    <p className="eyebrow">{bookName}</p>
    <h1 className="page-title">Our recipe book.</h1>
    <p className="muted">Sign in to find something good to cook.</p>
    {!configured ? <p role="status">The book is being connected. Come back shortly.</p> : <form action={signIn} className="stack">
      {params.error && <p role="alert" className="error-message">{params.error === 'expired' ? 'That sign-in link expired. Request a new one.' : 'Check your email and password and try again.'}</p>}
      <div className="field"><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" autoComplete="username" required /></div>
      <div className="field"><Label htmlFor="password">Password</Label><Input id="password" name="password" type="password" autoComplete="current-password" required /></div>
      <Button type="submit">Sign in</Button>
      <Link href="/auth/recover" className="muted">Forgot your password?</Link>
    </form>}
  </main>;
}
