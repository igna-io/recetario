import { getTranslator } from '@/lib/server/locale';
import { LanguageSwitcher } from '@/components/locale-provider';
import { bookName } from '@/lib/branding';
import Link from 'next/link';
import { ConsentForm } from './consent-form';
export const dynamic = 'force-dynamic';
export default async function ConsentPage({ searchParams }: { searchParams: Promise<{ authorization_id?: string }> }) {
  const t = await getTranslator();
  const { authorization_id } = await searchParams;
  return <main id="main" className="auth-shell stack">
    <LanguageSwitcher />
    <p className="eyebrow">{bookName}</p><h1 className="page-title">{t('Connect your agent.')}</h1>
    {authorization_id ? <ConsentForm authorizationId={authorization_id} /> : <><p className="muted">{t('Start this connection in ChatGPT or Claude.')}</p><Link href="/connections">{t('Open connections')}</Link></>}
  </main>;
}
