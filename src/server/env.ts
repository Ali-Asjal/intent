import { signInProviders, type SignInProvider } from '@/contracts/sign-in';

/** Read when first needed, so that `next build` works without secrets. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`The environment variable ${name} is not set. See .env.example.`);
  return value;
}

// Each preview deployment has an address of its own.
const isPreview = () => process.env.VERCEL_ENV === 'preview';

/** The address the app is served from. */
export function appUrl(): string {
  const preview = process.env.VERCEL_URL;
  return isPreview() && preview ? `https://${preview}` : requireEnv('BETTER_AUTH_URL');
}

/** Other addresses of the same deployment that can sign in. */
export function otherOrigins(): string[] {
  const branch = process.env.VERCEL_BRANCH_URL;
  return isPreview() && branch ? [`https://${branch}`] : [];
}

type Credentials = { clientId: string; clientSecret: string };

/**
 * The other sites that can sign people in: those with both an ID and a secret. None in previews,
 * because these sites only return to one fixed address.
 */
export function providerCredentials(): Partial<Record<SignInProvider, Credentials>> {
  if (isPreview()) return {};
  const found: Partial<Record<SignInProvider, Credentials>> = {};
  for (const provider of signInProviders) {
    const clientId = process.env[`${provider.toUpperCase()}_CLIENT_ID`];
    const clientSecret = process.env[`${provider.toUpperCase()}_CLIENT_SECRET`];
    if (clientId && clientSecret) found[provider] = { clientId, clientSecret };
  }
  return found;
}

/** How often something can be tried, which local work and tests raise. */
export function attemptLimit(name: string, usual: number): number {
  const value = process.env[name];
  return value ? Number(value) : usual;
}
