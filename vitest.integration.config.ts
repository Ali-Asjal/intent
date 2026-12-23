import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// These tests need a migrated Postgres database, given by DATABASE_URL or `.env`.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['tests/integration/**/*.test.ts'],
    setupFiles: ['tests/integration/setup.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
