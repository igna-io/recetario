import { bookName } from '@/lib/branding';
import Link from 'next/link';
import { ConsentForm } from './consent-form';
export const dynamic = 'force-dynamic';
export default async function ConsentPage({ searchParams }: { searchParams: Promise<{ authorization_id?: string }> }) {
  const { authorization_id } = await searchParams;
  return <main className="auth-shell stack">
    <p className="eyebrow">{bookName}</p><h1 className="page-title">Connect your agent.</h1>
    {authorization_id ? <ConsentForm authorizationId={authorization_id} /> : <><p className="muted">Start this connection in ChatGPT or Claude.</p><Link href="/connections">Open connections</Link></>}
  </main>;
}
