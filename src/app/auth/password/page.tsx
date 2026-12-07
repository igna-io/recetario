import { getTranslator } from '@/lib/server/locale';
import { LanguageSwitcher } from '@/components/locale-provider';
import { bookName } from '@/lib/branding';
import { redirect } from 'next/navigation';
import { requireActor, requireAppSession } from '@/lib/server/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
export const dynamic = 'force-dynamic';

export default async function PasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const t = await getTranslator();
  const { error } = await searchParams;
  async function save(form: FormData) {
    'use server';
    const actor = await requireActor(); requireAppSession(actor);
    const password = String(form.get('password') || '');
    if (password.length < 12 || password.length > 200) redirect('/auth/password?error=length');
    const { error } = await actor.supabase.auth.updateUser({ password });
    if (error) redirect('/auth/password?error=failed');
    redirect('/');
  }
  return <main id="main" className="auth-shell stack">
    <LanguageSwitcher />
    <p className="eyebrow">{bookName}</p><h1 className="page-title">{t('Set your password.')}</h1>
    <p className="muted">{t('Use at least 12 characters.')}</p>
    <form action={save} className="stack">
      {error && <p role="alert" className="error-message">{error === 'length' ? t('Use between 12 and 200 characters.') : t('Your password could not be saved. Request a new recovery link and try again.')}</p>}
      <div className="field"><Label htmlFor="new-password">{t('New password')}</Label><Input id="new-password" name="password" type="password" minLength={12} maxLength={200} autoComplete="new-password" required /></div>
      <Button type="submit">{t('Save password')}</Button>
    </form>
  </main>;
}
