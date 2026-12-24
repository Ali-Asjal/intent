import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { requireEnv } from '../env';
import { Prisma, PrismaClient } from './generated/prisma/client';

// A build can load this file more than once, as it does for pages and for API routes. The pool is
// kept on `globalThis` so that the copies share it, and `DATABASE_POOL_MAX` holds for the process.
const shared = globalThis as { databasePool?: Pool };

// Not shared: hot reloading loads this file again after the client is regenerated.
let client: PrismaClient | undefined;

export function db(): PrismaClient {
  if (!client) {
    shared.databasePool ??= new Pool({
      connectionString: requireEnv('DATABASE_URL'),
      // `prisma dev` mixes up the replies to parallel connections, so it needs a limit of 1.
      max: Number(process.env.DATABASE_POOL_MAX || 10),
    });
    client = new PrismaClient({ adapter: new PrismaPg(shared.databasePool) });
  }
  return client;
}

/** The database, or a transaction on it. */
export type Database = Prisma.TransactionClient;

/** Whether a write failed because the record is already there. */
export const isDuplicate = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
