'use client';
import { useEffect, useState } from 'react';
import { bookName } from '@/lib/branding';
import { AlertDialog } from 'radix-ui';
import { Check, Copy, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readResponse } from './api';

interface Connection { clientId: string; name: string; canRead: boolean; canWrite: boolean; revoked: boolean }
interface ConnectionData { mcpUrl: string; connections: Connection[] }

export function ConnectionsView() {
  const [data, setData] = useState<ConnectionData | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [revoking, setRevoking] = useState('');
  const [confirm, setConfirm] = useState<Connection | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/connections', { signal: controller.signal, cache: 'no-store' }).then(readResponse<ConnectionData>).then(setData).catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load connections.'); });
    return () => controller.abort();
  }, []);
  async function copy() {
    if (!data) return;
    try { await navigator.clipboard.writeText(data.mcpUrl); setCopied(true); } catch { setError('Copy the server address from the field below.'); }
  }
  async function revoke(connection: Connection) {
    setRevoking(connection.clientId); setError('');
    try {
      await readResponse(await fetch('/api/connections', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId: connection.clientId, action: 'revoke' }) }));
      setData(previous => previous ? { ...previous, connections: previous.connections.map(item => item.clientId === connection.clientId ? { ...item, revoked: true, canRead: false, canWrite: false } : item) } : previous);
      setConfirm(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not disconnect.'); }
    finally { setRevoking(''); }
  }
  return <main id="main" className="page-shell connections-shell">
    <div className="page-heading"><div><p className="eyebrow">Bring your agent to the kitchen</p><h1 className="page-title">Connect once.<br />Keep cooking.</h1><p className="page-description">The same book, whether you’re here or in a conversation.</p></div></div>
    {error && <p className="error-message mb-6" role="alert">{error}</p>}
    <section className="settings-section"><h2>Your cookbook connection</h2><p>Add this server in your agent’s connector settings. Choose OAuth, then sign in with your cookbook email and password.</p>
      <div className="connection-url"><label htmlFor="mcp-url" className="sr-only">MCP server address</label><Input id="mcp-url" value={data?.mcpUrl || ''} placeholder="Loading server address…" readOnly onFocus={event => event.target.select()} /><Button variant="outline" onClick={copy} disabled={!data} aria-label="Copy server address">{copied ? <Check size={16} /> : <Copy size={16} />}</Button></div>{copied && <p role="status" className="status-message">Copied.</p>}
      <details className="source-entry"><summary>Connect ChatGPT</summary><ol><li>In ChatGPT on the web, add a custom MCP connector or plugin.</li><li>Name it “{bookName}”, paste the server address above, and choose OAuth.</li><li>Leave the optional client ID and client secret empty.</li><li>Sign in with your cookbook account and approve access.</li></ol><p>Custom connectors and available actions depend on your ChatGPT account.</p></details>
      <details className="source-entry"><summary>Connect Claude</summary><ol><li>In Claude’s connector settings, add a custom connector.</li><li>Name it “{bookName}” and paste the server address above.</li><li>Leave the optional OAuth client ID and client secret empty.</li><li>Sign in with your cookbook account and approve access.</li></ol></details>
    </section>
    <section className="settings-section"><h2>Try saying…</h2><p className="prompt-example">“Save this pizza recipe, and keep The Dough Guy as its source.”</p><p className="prompt-example">“The longer fermentation worked. Add a note and cite the source we saved.”</p><p className="prompt-example">“Show me our pizza recipe and what we wanted to change.”</p></section>
    <section className="settings-section"><h2>Your connections</h2><p>Manage the agents you’ve connected through your account. Disconnecting leaves your recipes and notes in the book.</p>{data ? data.connections.length ? data.connections.map(connection => <div className="connection-row" key={connection.clientId}><div><strong>{connection.name}</strong><p>{connection.revoked || !connection.canRead ? 'Disconnected' : connection.canWrite ? 'Can read recipes and save changes' : 'Can read recipes'}</p></div>{!connection.revoked && connection.canRead && <Button variant="outline" size="sm" onClick={() => setConfirm(connection)}>Disconnect</Button>}</div>) : <p className="mt-5">No agents connected yet. Add the server in your agent to get started.</p> : <p role="status">Loading connections…</p>}</section>
    <section className="settings-section"><h2>A copy for safekeeping</h2><p>Download your recipes, saved source material, cooking notes, and every version as one JSON file.</p><Button asChild variant="outline" className="mt-4"><a href="/api/export" download><Download size={15} />Download cookbook</a></Button></section>
    <AlertDialog.Root open={!!confirm} onOpenChange={value => { if (!value && !revoking) setConfirm(null); }}><AlertDialog.Portal><AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/20" /><AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg bg-background p-7 shadow-xl"><AlertDialog.Title className="section-title text-2xl!">Disconnect {confirm?.name}?</AlertDialog.Title><AlertDialog.Description className="small muted mt-4">This agent will lose access to your cookbook until you connect it again.</AlertDialog.Description><div className="flex justify-end gap-2 mt-7"><AlertDialog.Cancel asChild><Button variant="ghost" disabled={!!revoking}>Keep connected</Button></AlertDialog.Cancel><Button disabled={!!revoking} onClick={() => { if (confirm) void revoke(confirm); }}>{revoking ? 'Disconnecting…' : 'Disconnect'}</Button></div></AlertDialog.Content></AlertDialog.Portal></AlertDialog.Root>
  </main>;
}
