'use client';
import { bookName } from '@/lib/branding';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { LanguageSwitcher, useLocale } from '@/components/locale-provider';
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useLocale();
  return <main id="main" className="auth-shell"><LanguageSwitcher /><p className="eyebrow">{bookName}</p><h1 className="page-title">{t('A moment, please.')}</h1><p className="muted">{t('We couldn’t open the book. Try again, or sign in to reconnect.')}</p><div className="flex flex-wrap gap-3 mt-8"><Button onClick={reset}>{t('Try again')}</Button><Button asChild variant="outline"><Link href="/login">{t('Sign in')}</Link></Button></div></main>;
}
