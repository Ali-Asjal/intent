import { createHash, randomBytes } from 'node:crypto';
import type { BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthEndpoint, getSessionFromCtx } from 'better-auth/api';
import { confirmUpgradeSchema, signUpSchema } from '@/contracts/sign-in';
import { db } from '../db/client';
import type { Mailer } from '../mail/mailer';
import { alreadyJoined, confirmUpgrade, linkLasts } from '../mail/messages';
import { sendLater } from '../mail/send-later';

/**
 * A guest becomes permanent in place, keeping the same user. Everything they made stays theirs
 * without being moved, including recordings in their browser, which are filed under the user.
 */

const prefix = 'guest-upgrade:';
const identifierOf = (token: string) =>
  `${prefix}${createHash('sha256').update(token).digest('base64url')}`;

type Pending = { userId: string; name: string; email: string; password: string };

const refuse = (code: string, message: string) => new APIError('BAD_REQUEST', { code, message });

/** Who an account at Google or GitHub says its owner is. */
export type ProviderProfile = {
  name?: string | null;
  email?: string | null;
  emailVerified?: boolean;
  image?: string | null;
};

/**
 * Why a guest can't become the owner of this address, or null if they can. Accounts that aren't
 * guests are left to Better Auth, which lets them link an account with any address.
 */
export async function guestLinkProblem(userId: string, profile: ProviderProfile) {
  const user = await db().user.findUnique({ where: { id: userId } });
  if (!user?.isAnonymous) return null;
  const email = profile.email?.toLowerCase();
  // Without a confirmed address there would be nothing to know the account by.
  if (!email || !profile.emailVerified) return 'email_not_verified';
  const taken = await db().user.count({ where: { email, id: { not: userId } } });
  // Linking would turn that account's way in into a way into this one.
  return taken > 0 ? 'email_in_use' : null;
}

/** Called once Google or GitHub is linked. Does nothing for an account that isn't a guest's. */
export async function upgradeGuest(userId: string, profile: ProviderProfile) {
  if (!profile.email) return;
  await db().user.updateMany({
    where: { id: userId, isAnonymous: true },
    data: {
      isAnonymous: false,
      email: profile.email.toLowerCase(),
      emailVerified: true,
      name: profile.name?.trim() || 'Intent user',
      image: profile.image ?? null,
    },
  });
}

/**
 * Upgrading with an email address and password. Nothing about the guest changes until the address
 * is confirmed, so that asking with someone else's address doesn't hold it against them.
 */
export function guestUpgrade(mail: Mailer, site: string) {
  return {
    id: 'guest-upgrade',
    endpoints: {
      upgradeGuest: createAuthEndpoint(
        '/upgrade-guest/email',
        { method: 'POST', body: signUpSchema },
        async (context) => {
          const session = await getSessionFromCtx(context, { disableCookieCache: true });
          if (session?.user.isAnonymous !== true) {
            throw refuse('NOT_A_GUEST', 'Only a guest account can be upgraded.');
          }
          const { name, password } = context.body;
          const email = context.body.email.toLowerCase();
          // Before looking for the address, so that both answers take as long.
          const hash = await context.context.password.hash(password);

          if (await db().user.count({ where: { email } })) {
            // Only its owner is told that the address has an account.
            sendLater(mail, { to: email, ...alreadyJoined(site) });
          } else {
            const token = randomBytes(32).toString('base64url');
            const userId = session.user.id;
            const value: Pending = { userId, name, email, password: hash };
            // Only the newest link works.
            await db().verification.deleteMany({
              where: { identifier: { startsWith: prefix }, value: { contains: userId } },
            });
            await context.context.internalAdapter.createVerificationValue({
              identifier: identifierOf(token),
              value: JSON.stringify(value),
              expiresAt: new Date(Date.now() + linkLasts.confirm * 1000),
            });
            sendLater(mail, { to: email, ...confirmUpgrade(site, token) });
          }
          return context.json({ status: true });
        },
      ),
      confirmGuestUpgrade: createAuthEndpoint(
        '/upgrade-guest/confirm',
        { method: 'POST', body: confirmUpgradeSchema },
        async (context) => {
          const spent = refuse('INVALID_TOKEN', 'This link has expired or was already used.');
          const found = await context.context.internalAdapter.consumeVerificationValue(
            identifierOf(context.body.token),
          );
          if (!found || found.expiresAt < new Date()) throw spent;
          const { userId, name, email, password } = JSON.parse(found.value) as Pending;
          const current = await getSessionFromCtx(context, { disableCookieCache: true });
          const here = current?.user.id === userId ? current.session.id : null;

          await db().$transaction(async (tx) => {
            if (await tx.user.count({ where: { email } })) {
              throw refuse('EMAIL_IN_USE', 'This address already has an account.');
            }
            const { count } = await tx.user.updateMany({
              where: { id: userId, isAnonymous: true },
              data: { isAnonymous: false, name, email, emailVerified: true },
            });
            // Deleted by the clean-up, or upgraded another way since.
            if (count === 0) throw spent;
            await tx.account.create({
              data: {
                id:
                  context.context.generateId({ model: 'account' }) ||
                  randomBytes(16).toString('hex'),
                userId,
                accountId: userId,
                providerId: 'credential',
                password,
              },
            });
            // If the address isn't the guest's own, whoever it belongs to is now the only one in.
            await tx.session.deleteMany({
              where: { userId, ...(here && { id: { not: here } }) },
            });
          });
          return context.json({ signedIn: here !== null });
        },
      ),
    },
  } satisfies BetterAuthPlugin;
}
