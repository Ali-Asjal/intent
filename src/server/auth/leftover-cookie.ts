import { getSessionFromCtx } from 'better-auth/api';

/**
 * Signs someone in as if the browser didn't have a session cookie, when the one it has no longer
 * opens anything, as after a guest is cleaned up. `anonymous` looks up who the browser was before
 * once the new session is made, and finding no one would delete the new cookie with the old.
 */
export async function ignoreLeftoverCookie(context: Parameters<typeof getSessionFromCtx>[0]) {
  const sent = context.headers?.get('cookie');
  if (!sent || (await getSessionFromCtx(context, { disableRefresh: true }))) return;
  const { name } = context.context.authCookies.sessionToken;
  const cookie = sent
    .split(';')
    .map((pair) => pair.trim())
    .filter((pair) => !pair.startsWith(`${name}=`))
    .join('; ');
  return { context: { headers: new Headers({ cookie }) } };
}
