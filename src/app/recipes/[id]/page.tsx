import { notFound, redirect } from 'next/navigation';
import { AppHeader } from '@/components/app-header';
import { RecipeDetailView } from '@/components/recipe-detail';
import { requireActor } from '@/lib/server/auth';
import { AppError } from '@/lib/server/errors';
import { getRecipe } from '@/lib/server/service';
import { getLocale } from '@/lib/server/locale';
import { locales, parseLocale } from '@/lib/i18n';

export const dynamic = 'force-dynamic';
export default async function RecipePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ version?: string; locale?: string; translationRevision?: string; panel?: string; note?: string }> }) {
  const [{ id }, query, uiLocale] = await Promise.all([params, searchParams, getLocale()]);
  if (!/^[\da-f-]{36}$/i.test(id)) notFound();
  if (query.locale !== undefined && !locales.includes(query.locale as typeof locales[number])) notFound();
  const contentLocale = query.locale === undefined ? uiLocale : parseLocale(query.locale);
  const destination = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (typeof value === 'string') destination.set(key, value);
  const next = `/recipes/${id}${destination.size ? `?${destination}` : ''}`;
  const actor = await requireActor().catch(error => { if (error instanceof AppError && error.status === 401) redirect(`/login?next=${encodeURIComponent(next)}`); throw error; });
  const version = query.version === undefined ? undefined : Number(query.version);
  const translationRevision = query.translationRevision === undefined ? undefined : Number(query.translationRevision);
  if ([version, translationRevision].some(value => value !== undefined && (!Number.isInteger(value) || value < 1))) notFound();
  const detail = await getRecipe({ recipeId: id, locale: contentLocale, ...(version ? { version } : {}), ...(translationRevision ? { translationRevision } : {}) }, actor, { includeAllSourceText: true }).catch(error => { if (error instanceof AppError && error.status === 404) notFound(); throw error; });
  return <><AppHeader name={actor.name} /><RecipeDetailView key={`${id}-${detail.recipe.version}`} detail={detail} contentLocale={contentLocale} /></>;
}
