import type { NextConfig } from 'next';

// The content security policy is in `src/proxy.ts`, because it changes with every request.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  // Recording needs the camera, on this site only. Nothing uses the rest.
  {
    key: 'Permissions-Policy',
    value: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
  },
];

const nextConfig: NextConfig = {
  // Stop `next dev` and `next build` from writing assistant instruction files or upgrade prompts.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  devIndicators: false,
  poweredByHeader: false,
  reactStrictMode: true,
  headers: () =>
    Promise.resolve([
      { source: '/:path*', headers: securityHeaders },
      {
        // A new version of a font gets a new name.
        source: '/fonts/:file*.woff2',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ]),
};

export default nextConfig;
