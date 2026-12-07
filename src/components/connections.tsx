'use client';
import { useEffect, useState } from 'react';
import { bookName } from '@/lib/branding';
import { AlertDialog } from 'radix-ui';
import { Check, Copy, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readResponse, errorMessage } from './api';
import { useLocale } from './locale-provider';

interface Connection { clientId: string; name: string; canRead: boolean; canWrite: boolean; revoked: boolean }
interface ConnectionData { mcpUrl: string; connections: Connection[] }

export function ConnectionsView() {
  const { t } = useLocale();
  const [data, setData] = useState<ConnectionData | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [revoking, setRevoking] = useState('');
  const [confirm, setConfirm] = useState<Connection | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/connections', { signal: controller.signal, cache: 'no-store' }).then(readResponse<ConnectionData>).then(setData).catch(cause => { if (!controller.signal.aborted) setError(errorMessage(cause, t, 'Could not load connections.')); });
    return () => controller.abort();
  }, [t]);
  async function copy() {
    if (!data) return;
    try { await navigator.clipboard.writeText(data.mcpUrl); setCopied(true); } catch { setError(t('Copy the server address from the field below.')); }
  }
  async function revoke(connection: Connection) {
    setRevoking(connection.clientId); setError('');
    try {
      await readResponse(await fetch('/api/connections', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId: connection.clientId, action: 'revoke' }) }));
      setData(previous => previous ? { ...previous, connections: previous.connections.map(item => item.clientId === connection.clientId ? { ...item, revoked: true, canRead: false, canWrite: false } : item) } : previous);
      setConfirm(null);
    } catch (cause) { setError(errorMessage(cause, t, 'Could not disconnect.')); }
    finally { setRevoking(''); }
  }
  return <main id="main" className="page-shell connections-shell">
    <div className="page-heading"><div><p className="eyebrow">{t('Bring your agent to the kitchen')}</p><h1 className="page-title">{t('Connect once.')}<br />{t('Keep cooking.')}</h1><p className="page-description">{t('The same book, whether you’re here or in a conversation.')}</p></div></div>
    {error && <p className="error-message mb-6" role="alert">{error}</p>}
    <section className="settings-section"><h2>{t('Your cookbook connection')}</h2><p>{t('Add this server in your agent’s connector settings. Choose OAuth, then sign in with your cookbook email and password.')}</p>
      <div className="connection-url"><label htmlFor="mcp-url" className="sr-only">{t('MCP server address')}</label><Input id="mcp-url" value={data?.mcpUrl || ''} placeholder={t('Loading server address…')} readOnly onFocus={event => event.target.select()} /><Button variant="outline" onClick={copy} disabled={!data} aria-label={t('Copy server address')}>{copied ? <Check size={16} /> : <Copy size={16} />}</Button></div>{copied && <p role="status" className="status-message">{t('Copied.')}</p>}
      <details className="source-entry"><summary>{t('Connect ChatGPT')}</summary><ol><li>{t('In ChatGPT on the web, add a custom MCP connector or plugin.')}</li><li>{t('Name it “{book}”, paste the server address above, and choose OAuth.', { book: bookName })}</li><li>{t('Leave the optional client ID and client secret empty.')}</li><li>{t('Sign in with your cookbook account and approve access.')}</li></ol><p>{t('Custom connectors and available actions depend on your ChatGPT account.')}</p></details>
      <details className="source-entry"><summary>{t('Connect Claude')}</summary><ol><li>{t('In Claude’s connector settings, add a custom connector.')}</li><li>{t('Name it “{book}” and paste the server address above.', { book: bookName })}</li><li>{t('Leave the optional OAuth client ID and client secret empty.')}</li><li>{t('Sign in with your cookbook account and approve access.')}</li></ol></details>
    </section>
    <section className="settings-section"><h2>{t('Try saying…')}</h2><p className="prompt-example">{t('Save this recipe and preserve its original sources.')}</p><p className="prompt-example">{t('Translate our bean recipe into Spanish and save the translation.')}</p><p className="prompt-example">{t('Help me adapt this recipe for an electric pressure cooker.')}</p></section>
    <section className="settings-section"><h2>{t('Your connections')}</h2><p>{t('Manage the agents you’ve connected through your account. Disconnecting leaves your recipes and notes in the book.')}</p>{data ? data.connections.length ? data.connections.map(connection => <div className="connection-row" key={connection.clientId}><div><strong>{connection.name}</strong><p>{connection.revoked || !connection.canRead ? t('Disconnected') : connection.canWrite ? t('Can read recipes and save changes') : t('Can read recipes')}</p></div>{!connection.revoked && connection.canRead && <Button variant="outline" size="sm" onClick={() => setConfirm(connection)}>{t('Disconnect')}</Button>}</div>) : <p className="mt-5">{t('No agents connected yet. Add the server in your agent to get started.')}</p> : <p role="status">{t('Loading connections…')}</p>}</section>
    <section className="settings-section"><h2>{t('A copy for safekeeping')}</h2><p>{t('Download your recipes, variations, translations, source material, notes, and every revision as one JSON file.')}</p><Button asChild variant="outline" className="mt-4"><a href="/api/export" download><Download size={15} />{t('Download cookbook')}</a></Button></section>
    <AlertDialog.Root open={!!confirm} onOpenChange={value => { if (!value && !revoking) setConfirm(null); }}><AlertDialog.Portal><AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/20" /><AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg bg-background p-7 shadow-xl"><AlertDialog.Title className="section-title text-2xl!">{t('Disconnect {name}?', { name: confirm?.name || '' })}</AlertDialog.Title><AlertDialog.Description className="small muted mt-4">{t('This agent will lose access to your cookbook until you connect it again.')}</AlertDialog.Description><div className="flex justify-end gap-2 mt-7"><AlertDialog.Cancel asChild><Button variant="ghost" disabled={!!revoking}>{t('Keep connected')}</Button></AlertDialog.Cancel><Button disabled={!!revoking} onClick={() => { if (confirm) void revoke(confirm); }}>{revoking ? t('Disconnecting…') : t('Disconnect')}</Button></div></AlertDialog.Content></AlertDialog.Portal></AlertDialog.Root>
  </main>;
}
