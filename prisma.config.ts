import { defineConfig } from 'prisma/config';

// The Prisma CLI doesn't read `.env` on its own. CI and Vercel set the variables directly.
try {
  process.loadEnvFile();
} catch {
  // No `.env` file.
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Empty is enough for `prisma generate`, which runs on install without a database.
  datasource: {
    url: process.env.DATABASE_URL ?? '',
    // Only `migrate dev` uses it, and only needs it set for `prisma dev`.
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL || undefined,
  },
});
