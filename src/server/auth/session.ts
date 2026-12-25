import { isRecentSignIn } from '@/domain/account/sign-in-methods';
import { getAuth } from './auth';

export type CurrentUser = { id: string; name: string; isGuest: boolean };

export async function currentUser(headers: Headers): Promise<CurrentUser | null> {
  const session = await getAuth().api.getSession({ headers });
  if (!session) return null;
  const { id, name, isAnonymous } = session.user;
  return { id, name, isGuest: isAnonymous === true };
}

export async function signedInRecently(headers: Headers): Promise<boolean> {
  const session = await getAuth().api.getSession({ headers });
  return session !== null && isRecentSignIn(session.session.createdAt, Date.now());
}
