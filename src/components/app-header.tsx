'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { bookLabel, bookMark, bookName } from '@/lib/branding';
import { Button } from '@/components/ui/button';
import { readResponse } from './api';
import { LanguageSwitcher, useLocale } from './locale-provider';

export function AppHeader({ name, active = 'book', demo = false }: { name?: string; active?: 'book' | 'connections'; demo?: boolean }) {
  const { t } = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY));
  async function logout() {
    setBusy(true); setError('');
    try { await readResponse(await fetch('/auth/logout', { method: 'POST' })); router.replace('/login'); router.refresh(); }
    catch { setError('Could not sign out. Try again.'); setBusy(false); }
  }
  return <>
    {demo && <div className="demo-banner">{t('Example book · Everything here is sample content.')} {configured && <Link href="/login" className="underline">{t('Sign in to your book')}</Link>}</div>}
    <header className="site-header">
      <Link href={demo ? '/demo' : '/'} className="brand" aria-label={t('{book} home', { book: bookName })}>{bookMark && <span className="brand-mark">{bookMark}</span>}<span className={bookMark ? 'brand-label' : 'brand-name'}>{bookLabel}</span></Link>
      <nav className="header-nav" aria-label={t('Main navigation')}>
        <Link href={demo ? '/demo' : '/'} aria-current={active === 'book' ? 'page' : undefined}>{t('Recipes')}</Link>
        {!demo && <Link href="/connections" aria-current={active === 'connections' ? 'page' : undefined}>{t('Connections')}</Link>}
        <LanguageSwitcher />
        {name && <span className="header-name">{name}</span>}
        {!demo && name && <Button className="header-signout" variant="ghost" size="sm" onClick={logout} disabled={busy}>{busy ? t('Signing out…') : t('Sign out')}</Button>}
      </nav>
    </header>
    {error && <div className="error-message mx-auto mt-4 max-w-3xl" role="alert">{t('Could not sign out. Try again.')}</div>}
  </>;
}
