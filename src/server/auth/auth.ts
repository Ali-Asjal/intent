import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { anonymous } from 'better-auth/plugins';
import { db } from '../db/client';
import { appUrl, attemptLimit, otherOrigins, providerCredentials, requireEnv } from '../env';
import { passwordLength, signUpSchema, timeZoneHeader } from '@/contracts/sign-in';
import { addSampleData } from '../services/sample-data';

/** Better Auth checks the email and password itself, but takes any name and any extra field. */
const checkSignUp = createAuthMiddleware((context) => {
  if (context.path === '/sign-up/email') {
    const result = signUpSchema.safeParse(context.body);
    if (!result.success) {
      throw new APIError('BAD_REQUEST', {
        code: 'INVALID_SIGN_UP',
        message: result.error.issues[0]?.message ?? 'The request is not valid.',
      });
    }
  }
  return Promise.resolve();
});

function createAuth() {
  const { google, github } = providerCredentials();
  const emailLimit = (usual: number) => ({
    window: 600,
    max: attemptLimit('AUTH_EMAIL_LIMIT', usual),
  });

  return betterAuth({
    secret: requireEnv('BETTER_AUTH_SECRET'),
    baseURL: appUrl(),
    trustedOrigins: otherOrigins(),
    database: prismaAdapter(db(), { provider: 'postgresql' }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: passwordLength.min,
      maxPasswordLength: passwordLength.max,
    },
    socialProviders: {
      ...(github && { github }),
      // Always asks which account, for people who have several.
      ...(google && { google: { ...google, prompt: 'select_account' as const } }),
    },
    account: {
      accountLinking: {
        // Nothing proves that whoever chose a password owns the address. Without this, someone could
        // sign up with another person's email and get into the account once its owner uses Google.
        requireLocalEmailVerified: true,
      },
    },
    // Where a failed sign-in through another site ends up when it can't tell where it began.
    onAPIError: { errorURL: `${appUrl()}/` },
    hooks: { before: checkSignUp },
    telemetry: { enabled: false },
    rateLimit: {
      enabled: true,
      // In the database, because serverless instances don't share memory.
      storage: 'database',
      customRules: {
        '/sign-in/anonymous': { window: 600, max: attemptLimit('AUTH_GUEST_LIMIT', 5) },
        '/sign-up/email': emailLimit(5),
        '/sign-in/email': emailLimit(10),
      },
    },
    databaseHooks: {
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
    plugins: [anonymous(), nextCookies()],
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  auth ??= createAuth();
  return auth;
}
