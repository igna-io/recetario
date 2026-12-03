'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export function ConsentForm({ authorizationId }: { authorizationId: string }) {
  const [client, setClient] = useState('');
  const [name, setName] = useState('');
  const [redirectHost, setRedirectHost] = useState('');
  const [canWrite, setCanWrite] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<{ id: string; request: Promise<{ status: number; ok: boolean; data: Record<string, unknown> }> } | null>(null);
  const next = `/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`;
  useEffect(() => {
    let active = true;
    if (pending.current?.id !== authorizationId) pending.current = { id: authorizationId, request: fetch(`/api/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`).then(async response => ({ status: response.status, ok: response.ok, data: await response.json() })) };
    pending.current.request.then(({ status, ok, data }) => {
      if (!active) return;
      if (status === 401) { window.location.replace(`/login?next=${encodeURIComponent(next)}`); return; }
      if (!ok) throw new Error(typeof data.error === 'string' ? data.error : 'This connection could not be opened.');
      if (typeof data.redirect_url === 'string') { window.location.assign(data.redirect_url); return; }
      setClient(String(data.client));
      setName(String(data.name));
      setRedirectHost(String(data.redirectHost));
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Connection failed.'); });
    return () => { active = false; };
  }, [authorizationId, next]);

  async function decide(approve: boolean) {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/oauth/consent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ authorizationId, approve, canWrite }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The connection could not be completed.');
      window.location.assign(data.redirect_url);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Connection failed.'); setBusy(false); }
  }

  return <section className="stack" aria-busy={busy}>
    {error && <p className="error-message" role="alert">{error}</p>}
    {client ? <><p className="muted">Signed in as {name}.</p><p><strong>{client}</strong> will be able to read the recipes and cooking notes in your shared book.</p>
      <p className="muted">Connecting to {redirectHost}.</p>
      <label className="flex items-start gap-3"><input type="checkbox" checked={canWrite} onChange={event => setCanWrite(event.target.checked)} disabled={busy} className="mt-1 size-4" /><span>Also allow saving recipes, edits, and cooking notes when I ask.</span></label>
      <p className="muted">Changes are credited to you. You can revoke access in Connections.</p>
      <div className="flex gap-3"><Button onClick={() => decide(true)} disabled={busy}>Connect</Button><Button variant="outline" onClick={() => decide(false)} disabled={busy}>Cancel</Button></div>
    </> : !error && <p className="muted" role="status">Checking the connection…</p>}
    <Link href="/connections" className="muted">Back to the book</Link>
  </section>;
}
