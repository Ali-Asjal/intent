import { apiRoute, noContent } from '@/server/api/http';
import { deleteAccount, exportAccount } from '@/server/services/account';

/** Everything kept about the account, as a file. */
export const GET = apiRoute(async ({ userId }) =>
  Response.json(await exportAccount(userId), {
    headers: {
      'content-disposition': 'attachment; filename="intent-data.json"',
      'cache-control': 'no-store',
    },
  }),
);

export const DELETE = apiRoute(async ({ userId }) => {
  await deleteAccount(userId);
  return noContent();
});
