import type { SignInMethods } from '@/contracts/account-methods';
import {
  describeSignInMethods,
  signInMethods,
  type SignInMethod,
} from '@/domain/account/sign-in-methods';
import { db } from '../db/client';
import { mailSettings, providerCredentials } from '../env';
import { ConflictError, NotFoundError } from './errors';

/** What Better Auth calls the account that holds a password. */
const providerIdOf = (method: SignInMethod) => (method === 'password' ? 'credential' : method);

const methodsOf = (accounts: readonly { providerId: string }[]) =>
  signInMethods.filter((method) =>
    accounts.some((account) => account.providerId === providerIdOf(method)),
  );

function availableMethods(): SignInMethod[] {
  const providers = providerCredentials();
  return signInMethods.filter((method) =>
    method === 'password' ? mailSettings() !== null : providers[method] !== undefined,
  );
}

export async function listSignInMethods(userId: string): Promise<SignInMethods> {
  const user = await db().user.findUnique({
    where: { id: userId },
    select: { email: true, isAnonymous: true, accounts: { select: { providerId: true } } },
  });
  if (!user) throw new NotFoundError();
  return {
    email: user.isAnonymous ? null : user.email,
    methods: describeSignInMethods(methodsOf(user.accounts), availableMethods()),
  };
}

export async function removeSignInMethod(userId: string, method: SignInMethod) {
  await db().$transaction(async (tx) => {
    // Held until the end, so that two removals at once can't each leave the other's as the way in.
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const accounts = await tx.account.findMany({
      where: { userId },
      select: { providerId: true },
    });
    const state = describeSignInMethods(methodsOf(accounts), availableMethods()).find(
      (one) => one.method === method,
    );
    if (!state?.linked) throw new NotFoundError();
    if (!state.removable) {
      throw new ConflictError('This is your only way to sign in. Connect another one first.');
    }
    await tx.account.deleteMany({ where: { userId, providerId: providerIdOf(method) } });
    // A link already sent would bring the password back.
    if (method === 'password') {
      await tx.verification.deleteMany({
        where: { value: userId, identifier: { startsWith: 'reset-password:' } },
      });
    }
  });
}
