import { PrismaClient, type Prisma } from '@prisma/client';
import { databaseUrl } from './lib/database-url';

// One Prisma client per process (serverless functions reuse it across warm invocations).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient({ datasourceUrl: databaseUrl(process.env.DATABASE_URL, process.env.NODE_ENV) });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

/** The client itself, or the one handed out inside a database transaction. */
export type Db = Prisma.TransactionClient;

/** All of it happens or none of it does. The limits allow for a database that is just waking up. */
export const inTransaction = <T>(work: (db: Db) => Promise<T>): Promise<T> => prisma.$transaction(work, { maxWait: 10_000, timeout: 20_000 });
