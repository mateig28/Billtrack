// Idempotent: the old read-only "guest" role becomes a normal "user" (everyone manages their own data now).
// Usage (from server/): npx ts-node src/scripts/migrate-roles.ts
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

import { prisma } from '../db';

if ((process.env.DATABASE_URL ?? '').includes('schema=baseline')) {
  throw new Error('Refusing to run against the baseline schema.');
}

prisma.user
  .updateMany({ where: { role: 'guest' }, data: { role: 'user' } })
  .then((r) => console.log(`Guest users moved to "user": ${r.count}`))
  .catch((err) => {
    console.error('Role migration failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
