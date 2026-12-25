import { signInMethodSchema } from '@/contracts/account-methods';
import { apiRoute, noContent } from '@/server/api/http';
import { signedInRecently } from '@/server/auth/session';
import { NotFoundError } from '@/server/services/errors';
import { removeSignInMethod } from '@/server/services/sign-in-methods';

export const DELETE = apiRoute<{ method: string }>(async ({ userId, request, params }) => {
  const method = signInMethodSchema.safeParse(params.method);
  if (!method.success) throw new NotFoundError();
  // Whoever finds a browser left signed in shouldn't be able to shut the owner out.
  if (!(await signedInRecently(request.headers))) {
    return Response.json(
      { error: 'Sign out and sign in again before removing a way to sign in.' },
      { status: 403 },
    );
  }
  await removeSignInMethod(userId, method.data);
  return noContent();
});
