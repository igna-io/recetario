import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/app-header';
import { ConnectionsView } from '@/components/connections';
import { requireActor, requireAppSession } from '@/lib/server/auth';
import { AppError } from '@/lib/server/errors';

export const dynamic = 'force-dynamic';
export default async function ConnectionsPage() {
  const actor = await requireActor().catch(error => { if (error instanceof AppError && error.status === 401) redirect('/login?next=/connections'); throw error; });
  requireAppSession(actor);
  return <><AppHeader name={actor.name} active="connections" /><ConnectionsView /></>;
}
