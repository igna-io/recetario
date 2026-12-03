import { requireActor, assertSameOrigin } from '@/lib/server/auth';
import { addCookingNote } from '@/lib/server/service';
import { addNoteSchema } from '@/lib/schemas';
import { apiResponse, jsonBody } from '@/lib/server/http';
import { databaseError } from '@/lib/server/errors';
export const dynamic = 'force-dynamic';
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    assertSameOrigin(request);
    const actor = await requireActor(request, 'write');
    const { id } = await context.params;
    const body = await jsonBody(request);
    const input = addNoteSchema.parse({ ...(body && typeof body === 'object' ? body : {}), recipeId: id });
    const note = await addCookingNote(input, actor);
    if (actor.clientId) return note;
    // The browser's expandable source panels need the preserved original text.
    const { data, error } = await actor.supabase.from('cooking_notes').select('sources').eq('id', note.id).single();
    databaseError(error);
    return { ...note, sources: data.sources };
  });
}
