import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { nextCookies } from 'better-auth/next-js';
import { anonymous } from 'better-auth/plugins';
import { db } from '../db/client';
import { appUrl, githubCredentials, otherOrigins, requireEnv } from '../env';
import { timeZoneHeader } from '@/contracts/sign-in';
import { addSampleData } from '../services/sample-data';

function createAuth() {
  const github = githubCredentials();

  return betterAuth({
    secret: requireEnv('BETTER_AUTH_SECRET'),
    baseURL: appUrl(),
    trustedOrigins: otherOrigins(),
    database: prismaAdapter(db(), { provider: 'postgresql' }),
    socialProviders: github ? { github } : {},
    telemetry: { enabled: false },
    rateLimit: {
      enabled: true,
      // In the database, because serverless instances don't share memory.
      storage: 'database',
      customRules: {
        '/sign-in/anonymous': { window: 600, max: Number(process.env.AUTH_GUEST_LIMIT ?? 5) },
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
