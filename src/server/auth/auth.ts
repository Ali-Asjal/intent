import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { anonymous } from 'better-auth/plugins';
import { db } from '../db/client';
import { logError } from '../log';
import { isRecentSignIn } from '@/domain/account/sign-in-methods';
import { appUrl, attemptLimit, otherOrigins, providerCredentials, requireEnv } from '../env';
import { passwordLength, signUpSchema, timeZoneHeader } from '@/contracts/sign-in';
import { mailer } from '../mail/mailer';
import { alreadyJoined, choosePassword, confirmAddress, linkLasts } from '../mail/messages';
import { sendLater } from '../mail/send-later';
import { addSampleData } from '../services/sample-data';
import {
  guestLinkProblem,
  guestUpgrade,
  upgradeGuest,
  type ProviderProfile,
} from './guest-upgrade';
import { ignoreLeftoverCookie } from './leftover-cookie';

/** Better Auth checks the email and password itself, but takes any name and any extra field. */
const checkRequest = createAuthMiddleware(async (context) => {
  if (context.path === '/link-social') {
    // Linking with a token from the browser would skip the check on what a guest links.
    if ((context.body as { idToken?: unknown }).idToken) {
      throw new APIError('BAD_REQUEST', { message: 'Connect this account through its own site.' });
    }
    // Whoever finds a browser left signed in shouldn't be able to add a way in of their own. A
    // guest is left alone, having no way to sign in again.
    const current = await getSessionFromCtx(context, { disableCookieCache: true });
    if (
      current &&
      current.user.isAnonymous !== true &&
      !isRecentSignIn(current.session.createdAt, Date.now())
    ) {
      throw new APIError('FORBIDDEN', {
        code: 'SESSION_NOT_FRESH',
        message: 'Sign out and sign in again before connecting an account.',
      });
    }
  }
  if (context.path === '/sign-up/email') {
    const result = signUpSchema.safeParse(context.body);
    if (!result.success) {
      throw new APIError('BAD_REQUEST', {
        code: 'INVALID_SIGN_UP',
        message: result.error.issues[0]?.message ?? 'The request is not valid.',
      });
    }
  }
  if (context.path.startsWith('/sign-in/') || context.path.startsWith('/callback/')) {
    return ignoreLeftoverCookie(context);
  }
  return;
});

/** A reset proves who owns the address, and leaves no other way in that was open before it. */
async function finishReset(userId: string) {
  await db().user.update({ where: { id: userId }, data: { emailVerified: true } });
  await db().verification.deleteMany({
    where: { value: userId, identifier: { startsWith: 'reset-password:' } },
  });
}

function createAuth() {
  const mail = mailer();
  const site = appUrl();
  const { google, github } = providerCredentials();
  // What the other site said about the account being linked, kept for the rest of that request.
  const linking = new WeakMap<object, ProviderProfile>();
  const emailLimit = (usual: number) => ({
    window: 600,
    max: attemptLimit('AUTH_EMAIL_LIMIT', usual),
  });

  return betterAuth({
    secret: requireEnv('BETTER_AUTH_SECRET'),
    baseURL: site,
    trustedOrigins: otherOrigins(),
    database: prismaAdapter(db(), { provider: 'postgresql' }),
    emailAndPassword: {
      // Without mail, a forgotten password would lose the account.
      enabled: mail !== null,
      minPasswordLength: passwordLength.min,
      maxPasswordLength: passwordLength.max,
      // Also makes signing up answer alike whether or not the address has an account.
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: linkLasts.reset,
      ...(mail && {
        sendResetPassword: ({ user, token }) => {
          // A guest's address is made up.
          if (!('isAnonymous' in user && user.isAnonymous === true)) {
            sendLater(mail, { to: user.email, ...choosePassword(site, token) });
          }
          return Promise.resolve();
        },
        onExistingUserSignUp: ({ user }) => {
          sendLater(mail, { to: user.email, ...alreadyJoined(site) });
          return Promise.resolve();
        },
        onPasswordReset: ({ user }) => finishReset(user.id),
      }),
    },
    ...(mail && {
      emailVerification: {
        expiresIn: linkLasts.confirm,
        sendOnSignIn: true,
        // Someone who confirms an account that isn't theirs would otherwise start using it, while
        // whoever made it still knows the password.
        autoSignInAfterVerification: false,
        sendVerificationEmail: ({ user, token }) => {
          sendLater(mail, { to: user.email, ...confirmAddress(site, token) });
          return Promise.resolve();
        },
      },
    }),
    user: {
      validateUserInfo: async ({ user, source }, context) => {
        if (source.action !== 'link-account' || !user.id) return;
        const problem = await guestLinkProblem(user.id, user);
        if (problem) return { error: problem };
        linking.set(context.context, user);
        return;
      },
    },
    socialProviders: {
      ...(github && { github }),
      // Always asks which account, for people who have several.
      ...(google && { google: { ...google, prompt: 'select_account' as const } }),
    },
    account: {
      accountLinking: {
        // For someone signed in who asks to connect another account, whose address is often
        // different. Signing in still joins accounts only by an address that both have confirmed.
        allowDifferentEmails: true,
        // Until an address is confirmed, nothing proves that whoever chose the password owns it.
        // Without this, someone could sign up with another person's email and get into the account
        // once its owner uses Google.
        requireLocalEmailVerified: true,
      },
    },
    // Where a failed sign-in through another site ends up when it can't tell where it began.
    onAPIError: { errorURL: `${site}/` },
    hooks: { before: checkRequest },
    // Removing a way to sign in goes through `/api/v1`, which counts only those that work here.
    disabledPaths: ['/unlink-account'],
    telemetry: { enabled: false },
    // The library's own messages can name an address, so only the errors in them are logged.
    logger: {
      level: 'error',
      log: (_level, _message, ...details: unknown[]) => {
        logError(
          'auth',
          details.find((detail) => detail instanceof Error),
        );
      },
    },
    rateLimit: {
      enabled: true,
      // In the database, because serverless instances don't share memory.
      storage: 'database',
      customRules: {
        '/sign-in/anonymous': { window: 600, max: attemptLimit('AUTH_GUEST_LIMIT', 5) },
        '/sign-up/email': emailLimit(5),
        '/sign-in/email': emailLimit(10),
        '/request-password-reset': emailLimit(5),
        '/send-verification-email': emailLimit(5),
        '/reset-password': emailLimit(10),
        '/upgrade-guest/email': emailLimit(5),
        '/upgrade-guest/confirm': emailLimit(10),
      },
    },
    databaseHooks: {
      account: {
        create: {
          after: async (account, context) => {
            const profile = context && linking.get(context.context);
            if (profile) await upgradeGuest(account.userId, profile);
          },
        },
      },
      user: {
        create: {
          after: async (user, context) => {
            if (user.isAnonymous !== true) return;
            await addSampleData(user.id, context?.headers?.get(timeZoneHeader));
          },
        },
      },
    },
    // `nextCookies` has to stay last.
    plugins: [anonymous(), ...(mail ? [guestUpgrade(mail, site)] : []), nextCookies()],
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  auth ??= createAuth();
  return auth;
}
