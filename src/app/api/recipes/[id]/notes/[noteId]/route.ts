import { requireActor } from '@/lib/server/auth';
import { getCookingNote } from '@/lib/server/service';
import { apiResponse } from '@/lib/server/http';

export const dynamic = 'force-dynamic';
export async function GET(request: Request, context: { params: Promise<{ id: string; noteId: string }> }) {
  return apiResponse(async () => {
    const actor = await requireActor(request);
    const { id, noteId } = await context.params;
    return getCookingNote({ recipeId: id, noteId }, actor);
  });
}
