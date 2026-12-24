import { PrismaPg } from '@prisma/adapter-pg';
import { requireEnv } from '../env';
import { Prisma, PrismaClient } from './generated/prisma/client';

// Kept on `globalThis` so that hot reloading doesn't open a new pool on every change. The class is
// remembered too: regenerating the client makes a new one, which needs a new instance.
const cache = globalThis as { prisma?: { from: typeof PrismaClient; client: PrismaClient } };

export function db(): PrismaClient {
  if (cache.prisma?.from !== PrismaClient) {
    const client = new PrismaClient({
      adapter: new PrismaPg({
        connectionString: requireEnv('DATABASE_URL'),
        // `prisma dev` mixes up the replies to parallel connections, so it needs a limit of 1.
        max: Number(process.env.DATABASE_POOL_MAX || 10),
      }),
    });
    cache.prisma = { from: PrismaClient, client };
  }
  return cache.prisma.client;
}

/** The database, or a transaction on it. */
export type Database = Prisma.TransactionClient;

/** Whether a write failed because the record is already there. */
export const isDuplicate = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
