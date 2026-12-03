import { requireActor, requireAppSession } from '@/lib/server/auth';
import { exportBook } from '@/lib/server/service';
import { apiResponse } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const response = await apiResponse(async () => {
    const actor = await requireActor(request);
    requireAppSession(actor);
    return exportBook(actor);
  });
  if (response.ok) response.headers.set('Content-Disposition', 'attachment; filename="cookbook.json"');
  return response;
}
