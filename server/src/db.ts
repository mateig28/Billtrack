import { PrismaClient, type Prisma } from '@prisma/client';

// One Prisma client per process (serverless functions reuse it across warm invocations).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * On a laptop Prisma opens two connections per processor core. The local app shares a small database server
 * with the live one, so it gets a handful. In production the connection pooler keeps count.
 */
function databaseUrl(): string | undefined {
  const url = process.env.DATABASE_URL;
  if (!url || process.env.NODE_ENV === 'production' || url.includes('connection_limit=')) return url;
  return `${url}${url.includes('?') ? '&' : '?'}connection_limit=5&pool_timeout=30`;
}

export const prisma = globalForPrisma.prisma ?? new PrismaClient({ datasourceUrl: databaseUrl() });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

/** The client itself, or the one handed out inside a database transaction. */
export type Db = Prisma.TransactionClient;

/** All of it happens or none of it does. The limits allow for a database that is just waking up. */
export const inTransaction = <T>(work: (db: Db) => Promise<T>): Promise<T> => prisma.$transaction(work, { maxWait: 10_000, timeout: 20_000 });
