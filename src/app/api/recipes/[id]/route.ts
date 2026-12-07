import { requireActor } from '@/lib/server/auth';
import { getRecipe } from '@/lib/server/service';
import { getRecipeSchema } from '@/lib/schemas';
import { apiResponse } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const params = new URL(request.url).searchParams;
    return getRecipe(getRecipeSchema.parse({ recipeId: id, version: params.has('version') ? Number(params.get('version')) : undefined, notesCursor: params.has('notesCursor') ? Number(params.get('notesCursor')) : undefined, sourceIds: params.has('sourceIds') ? params.get('sourceIds')!.split(',').filter(Boolean) : undefined, locale: params.get('locale') || undefined, translationRevision: params.has('translationRevision') ? Number(params.get('translationRevision')) : undefined }), actor, { includeAllSourceText: !actor.clientId });
  });
}
