import { AppHeader } from '@/components/app-header';
import { Book } from '@/components/book';
import { RecipeDetailView } from '@/components/recipe-detail';
import { getDemoRecipeDetail, searchDemoRecipes } from '@/components/demo-data';
import { getLocale } from '@/lib/server/locale';
import { parseLocale } from '@/lib/i18n';

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ recipe?: string; query?: string; tag?: string; cursor?: string; locale?: string }> }) {
  const [params, uiLocale] = await Promise.all([searchParams, getLocale()]);
  const contentLocale = params.locale === undefined ? uiLocale : parseLocale(params.locale);
  const query = typeof params.query === 'string' ? params.query : '';
  const tag = typeof params.tag === 'string' ? params.tag.trim().toLowerCase() : '';
  const cursor = Number(params.cursor); const offset = Number.isInteger(cursor) && cursor >= 0 ? cursor : 0;
  const matching = searchDemoRecipes(query, tag, uiLocale); const recipes = matching.slice(offset, offset + 20);
  const detail = typeof params.recipe === 'string' ? getDemoRecipeDetail(params.recipe, contentLocale) : undefined;
  return <><AppHeader demo />{detail ? <RecipeDetailView key={`${detail.recipe.id}-${detail.recipe.version}`} detail={detail} contentLocale={contentLocale} demo /> : <Book recipes={recipes} nextCursor={matching.length > offset + 20 ? offset + 20 : null} query={query} tag={tag} demo />}</>;
}
