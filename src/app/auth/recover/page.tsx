import { getTranslator } from '@/lib/server/locale';
import { LanguageSwitcher } from '@/components/locale-provider';
import { bookName } from '@/lib/branding';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { cookieClient } from '@/lib/server/supabase';
import { appOrigin } from '@/lib/server/security';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
export const dynamic = 'force-dynamic';

export default async function Recover({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const t = await getTranslator();
  const { sent } = await searchParams;
  const emailRecoveryEnabled = process.env.ENABLE_EMAIL_RECOVERY === 'true';
  async function recover(form: FormData) {
    'use server';
    if (process.env.ENABLE_EMAIL_RECOVERY !== 'true') redirect('/auth/recover');
    const email = z.email().max(320).safeParse(String(form.get('email') || '').trim());
    if (email.success) {
      const client = await cookieClient();
      await client.auth.resetPasswordForEmail(email.data, { redirectTo: `${appOrigin()}/auth/callback` });
    }
    redirect('/auth/recover?sent=1');
  }
  return <main id="main" className="auth-shell stack">
    <LanguageSwitcher />
    <p className="eyebrow">{bookName}</p><h1 className="page-title">{t('Reset your password.')}</h1>
    {!emailRecoveryEnabled ? <p className="muted">{t('Use the private password setup link shared when your account was added. Ask your book administrator for a fresh link if it has expired.')}</p> : sent ? <p role="status">{t('If your account can receive a recovery link, it will arrive in your inbox shortly.')}</p> : <form action={recover} className="stack">
      <div className="field"><Label htmlFor="email">{t('Email')}</Label><Input id="email" name="email" type="email" autoComplete="email" required /></div>
      <Button type="submit">{t('Send recovery link')}</Button>
    </form>}
    <Link href="/login" className="muted">{t('Back to sign in')}</Link>
  </main>;
}
