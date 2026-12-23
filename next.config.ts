import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Stop `next dev` and `next build` from writing assistant instruction files or upgrade prompts.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  devIndicators: false,
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;
