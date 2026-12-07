import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/app-header';
import { Book } from '@/components/book';
import { requireActor } from '@/lib/server/auth';
import { AppError } from '@/lib/server/errors';
import { searchRecipes } from '@/lib/server/service';
import { getLocale } from '@/lib/server/locale';

export const dynamic = 'force-dynamic';
export default async function BookPage({ searchParams }: { searchParams: Promise<{ query?: string; tag?: string; cursor?: string }> }) {
  const params = await searchParams;
  const actor = await requireActor().catch(error => { if (error instanceof AppError && error.status === 401) redirect('/login'); throw error; });
  const query = typeof params.query === 'string' ? params.query : '';
  const tag = typeof params.tag === 'string' ? params.tag.trim().toLowerCase() : '';
  const cursor = Number(params.cursor);
  const data = await searchRecipes({ query, locale: await getLocale(), groupByDish: true, ...(tag ? { tag } : {}), ...(Number.isInteger(cursor) && cursor >= 0 ? { cursor } : {}) }, actor);
  return <><AppHeader name={actor.name} /><Book {...data} query={query} tag={tag} /></>;
}
