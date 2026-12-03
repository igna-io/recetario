import { notFound, redirect } from 'next/navigation';
import { AppHeader } from '@/components/app-header';
import { RecipeDetailView } from '@/components/recipe-detail';
import { requireActor } from '@/lib/server/auth';
import { AppError } from '@/lib/server/errors';
import { getRecipe } from '@/lib/server/service';

export const dynamic = 'force-dynamic';
export default async function RecipePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ version?: string }> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!/^[\da-f-]{36}$/i.test(id)) notFound();
  const actor = await requireActor().catch(error => { if (error instanceof AppError && error.status === 401) redirect(`/login?next=${encodeURIComponent(`/recipes/${id}`)}`); throw error; });
  const version = query.version === undefined ? undefined : Number(query.version);
  if (version !== undefined && (!Number.isInteger(version) || version < 1)) notFound();
  const detail = await getRecipe({ recipeId: id, ...(version ? { version } : {}) }, actor, { includeAllSourceText: true }).catch(error => { if (error instanceof AppError && error.status === 404) notFound(); throw error; });
  return <><AppHeader name={actor.name} /><RecipeDetailView key={`${id}-${detail.recipe.version}`} detail={detail} /></>;
}
