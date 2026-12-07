import { requireActor } from '@/lib/server/auth';
import { getRecipeHistory } from '@/lib/server/service';
import { historySchema } from '@/lib/schemas';
import { apiResponse } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const params = new URL(request.url).searchParams;
    return getRecipeHistory(historySchema.parse({ recipeId: id, cursor: params.has('cursor') ? Number(params.get('cursor')) : undefined, translationFor: params.has('version') || params.has('locale') ? { version: Number(params.get('version')), locale: params.get('locale') } : undefined }), actor);
  });
}
