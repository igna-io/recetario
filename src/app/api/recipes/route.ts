import { requireActor, assertSameOrigin } from '@/lib/server/auth';
import { searchRecipes, saveRecipe } from '@/lib/server/service';
import { searchSchema, saveRecipeSchema } from '@/lib/schemas';
import { apiResponse, jsonBody } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  return apiResponse(async () => {
    const actor = await requireActor(request);
    const params = new URL(request.url).searchParams;
    return searchRecipes(searchSchema.parse({ query: params.get('query') || undefined, tag: params.get('tag') || undefined, cursor: params.has('cursor') ? Number(params.get('cursor')) : undefined, locale: params.get('locale') || undefined, groupByDish: params.has('groupByDish') ? params.get('groupByDish') === 'true' ? true : params.get('groupByDish') === 'false' ? false : params.get('groupByDish') : undefined }), actor);
  });
}
export async function POST(request: Request) {
  return apiResponse(async () => {
    assertSameOrigin(request);
    const actor = await requireActor(request, 'write');
    return saveRecipe(saveRecipeSchema.parse(await jsonBody(request)), actor);
  });
}
