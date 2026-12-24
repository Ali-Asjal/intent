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

/** `null` turns GitHub sign-in off, as in previews: it only returns to one fixed address. */
export function githubCredentials() {
  if (isPreview()) return null;
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}
