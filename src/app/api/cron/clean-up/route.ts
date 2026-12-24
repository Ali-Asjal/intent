import { isCronRequest } from '@/server/api/cron';
import { cleanUp } from '@/server/services/account';

// Called once a day by the schedule in `vercel.json`, which sends the secret.
export async function GET(request: Request) {
  if (!isCronRequest(request)) return new Response(null, { status: 401 });
  try {
    return Response.json(await cleanUp());
  } catch (error) {
    console.error('Clean-up failed:', error instanceof Error ? error.name : typeof error);
    return new Response(null, { status: 500 });
  }
}
