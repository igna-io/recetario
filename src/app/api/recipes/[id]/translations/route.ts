import { requireActor, assertSameOrigin } from '@/lib/server/auth';
import { saveRecipeTranslation } from '@/lib/server/service';
import { saveRecipeTranslationSchema } from '@/lib/schemas';
import { apiResponse, jsonBody } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    assertSameOrigin(request);
    const actor = await requireActor(request, 'write');
    const { id } = await context.params;
    const body = await jsonBody(request);
    return saveRecipeTranslation(saveRecipeTranslationSchema.parse({ ...(body as Record<string, unknown>), recipeId: id }), actor);
  });
}
