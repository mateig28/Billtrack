import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import path from 'path';
import { CATEGORY_TREE } from './categories';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

if ((process.env.DATABASE_URL ?? '').includes('schema=baseline')) {
  throw new Error('Refusing to seed the baseline schema.');
}

const prisma = new PrismaClient();

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.length < 12) {
    throw new Error(`${name} is missing or shorter than 12 characters. Set it in .env before seeding.`);
  }
  return value;
}

const defaultUsers = [
  { username: 'mg', password: requireEnv('SEED_ADMIN_PASSWORD'), role: 'admin' },
  { username: 'guest', password: requireEnv('SEED_GUEST_PASSWORD'), role: 'guest' },
];

async function seed() {
  console.log('Seeding...');

  for (const def of CATEGORY_TREE) {
    const existing = await prisma.category.findFirst({ where: { name: def.name, type: def.type } });
    if (existing) {
      await prisma.category.update({
        where: { id: existing.id },
        data: { icon: def.icon, color: def.color, sortOrder: def.sortOrder, isDefault: true },
      });
    } else {
      await prisma.category.create({ data: { ...def, isDefault: true } });
      console.log(`Created category: ${def.name} (${def.type})`);
    }
  }

  for (const userData of defaultUsers) {
    // Existing users keep their password: seeding must never lock anyone out.
    const existing = await prisma.user.findUnique({ where: { username: userData.username } });
    if (existing) {
      console.log(`User exists, left unchanged: ${userData.username}`);
      continue;
    }
    const passwordHash = await bcrypt.hash(userData.password, 10);
    await prisma.user.create({ data: { username: userData.username, passwordHash, role: userData.role } });
    console.log(`Created user: ${userData.username} (${userData.role})`);
  }

  console.log('Seed complete.');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
