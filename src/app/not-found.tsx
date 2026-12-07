'use client';
import { bookName } from '@/lib/branding';
import Link from 'next/link';
import { LanguageSwitcher, useLocale } from '@/components/locale-provider';
export default function NotFound() { const { t } = useLocale(); return <main id="main" className="auth-shell"><LanguageSwitcher /><p className="eyebrow">{bookName}</p><h1 className="page-title">{t('A missing page.')}</h1><p className="muted">{t('This recipe or version could not be found.')}</p><Link className="quiet-link underline inline-block mt-7" href="/">{t('Back to the book')}</Link></main>; }
