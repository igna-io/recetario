import { AppHeader } from '@/components/app-header';
import { Book } from '@/components/book';
import { RecipeDetailView } from '@/components/recipe-detail';
import { demoRecipeDetails, searchDemoRecipes } from '@/components/demo-data';

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ recipe?: string; query?: string; tag?: string; cursor?: string }> }) {
  const params = await searchParams;
  const query = typeof params.query === 'string' ? params.query : '';
  const tag = typeof params.tag === 'string' ? params.tag.trim().toLowerCase() : '';
  const cursor = Number(params.cursor);
  const offset = Number.isInteger(cursor) && cursor >= 0 ? cursor : 0;
  const matching = searchDemoRecipes(query, tag);
  const recipes = matching.slice(offset, offset + 20);
  const detail = demoRecipeDetails.find(item => item.recipe.id === params.recipe);
  return <><AppHeader demo />{detail ? <RecipeDetailView key={detail.recipe.id} detail={detail} demo /> : <Book recipes={recipes} nextCursor={matching.length > offset + 20 ? offset + 20 : null} query={query} tag={tag} demo />}</>;
}
