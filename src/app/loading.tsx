'use client';
import { bookName } from '@/lib/branding';
import { useLocale } from '@/components/locale-provider';
export default function Loading() { const { t } = useLocale(); return <main id="main" className="page-shell" aria-label={t('Loading cookbook')} aria-busy="true"><p className="eyebrow">{bookName}</p><div className="loading-lines"><span style={{ width: '55%' }} /><span style={{ width: '80%' }} /><span style={{ width: '70%' }} /></div></main>; }
