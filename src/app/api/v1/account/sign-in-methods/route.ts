import { apiRoute } from '@/server/api/http';
import { listSignInMethods } from '@/server/services/sign-in-methods';

export const GET = apiRoute(async ({ userId }) =>
  Response.json(await listSignInMethods(userId), { headers: { 'cache-control': 'no-store' } }),
);
