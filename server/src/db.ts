import { PrismaClient } from '@prisma/client';

// One Prisma client per process (serverless functions reuse it across warm invocations).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
