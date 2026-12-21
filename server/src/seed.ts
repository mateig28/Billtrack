import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

const prisma = new PrismaClient();

// Categorii și subcategorii template (userId=null = global template)
const defaultCategories = [
  // Cheltuieli
  {
    name: 'Liber',
    type: 'expense',
    icon: '🎉',
    color: '#F59E0B',
    sortOrder: 1,
    subcategories: [
      { name: 'Ieșiri', sortOrder: 1 },
      { name: 'Mâncare/Cafea', sortOrder: 2 },
      { name: 'Haine', sortOrder: 3 },
      { name: 'Entertainment', sortOrder: 4 },
      { name: 'Transport', sortOrder: 5 },
      { name: 'Altele', sortOrder: 99 },
    ],
  },
  {
    name: 'Investiție în mine',
    type: 'expense',
    icon: '🚀',
    color: '#6366F1',
    sortOrder: 2,
    subcategories: [
      { name: 'Cursuri', sortOrder: 1 },
      { name: 'Cărți', sortOrder: 2 },
      { name: 'Tools/Software', sortOrder: 3 },
      { name: 'Networking', sortOrder: 4 },
      { name: 'Altele', sortOrder: 99 },
    ],
  },
  {
    name: 'Necesar',
    type: 'expense',
    icon: '🏠',
    color: '#64748B',
    sortOrder: 3,
    subcategories: [
      { name: 'Chirie', sortOrder: 1 },
      { name: 'Utilități', sortOrder: 2 },
      { name: 'Sănătate', sortOrder: 3 },
      { name: 'Telefon/Internet', sortOrder: 4 },
      { name: 'Altele', sortOrder: 99 },
    ],
  },
  // Venituri
  {
    name: 'Recurent',
    type: 'income',
    icon: '💰',
    color: '#22C55E',
    sortOrder: 1,
    subcategories: [
      { name: 'Internship', sortOrder: 1 },
      { name: 'Alocație', sortOrder: 2 },
      { name: 'Salariu', sortOrder: 3 },
      { name: 'Altele', sortOrder: 99 },
    ],
  },
  {
    name: 'Ocazional',
    type: 'income',
    icon: '🎁',
    color: '#3B82F6',
    sortOrder: 2,
    subcategories: [
      { name: 'Cadouri', sortOrder: 1 },
      { name: 'Freelancing', sortOrder: 2 },
      { name: 'Vânzări', sortOrder: 3 },
      { name: 'Altele', sortOrder: 99 },
    ],
  },
];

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

async function ensureUserSubcategories(userId: string) {
  const count = await prisma.subcategory.count({ where: { userId } });
  if (count > 0) return;

  const templates = await prisma.subcategory.findMany({ where: { userId: null } });
  if (templates.length === 0) return;

  await prisma.subcategory.createMany({
    data: templates.map((t) => ({
      name: t.name,
      categoryId: t.categoryId,
      sortOrder: t.sortOrder,
      userId,
    })),
  });
  console.log(`  ✅ Subcategorii copiate pentru user ${userId}`);
}

async function seed() {
  console.log('🌱 Pornind seed...');

  // Creăm/actualizăm categoriile și subcategoriile template
  for (const categoryData of defaultCategories) {
    const { subcategories, ...catFields } = categoryData;

    let category = await prisma.category.findFirst({
      where: { name: catFields.name, type: catFields.type },
    });

    if (!category) {
      category = await prisma.category.create({
        data: { ...catFields, isDefault: true },
      });
      console.log(`✅ Categorie creată: ${category.name} (${category.type})`);
    } else {
      console.log(`⏭️  Categorie există deja: ${category.name}`);
    }

    // Creăm subcategoriile template (userId=null) dacă nu există
    for (const subData of subcategories) {
      const existingSub = await prisma.subcategory.findFirst({
        where: { name: subData.name, categoryId: category.id, userId: null },
      });

      if (!existingSub) {
        await prisma.subcategory.create({
          data: {
            name: subData.name,
            categoryId: category.id,
            sortOrder: subData.sortOrder,
            userId: null, // template global
          },
        });
        console.log(`  ✅ Template subcategorie creată: ${subData.name}`);
      }
    }
  }

  // Creăm userii și copiem subcategoriile pentru ei
  for (const userData of defaultUsers) {
    let user = await prisma.user.findUnique({ where: { username: userData.username } });

    if (!user) {
      const passwordHash = await bcrypt.hash(userData.password, 10);
      user = await prisma.user.create({
        data: { username: userData.username, passwordHash, role: userData.role },
      });
      console.log(`✅ User creat: ${userData.username} (${userData.role})`);
    } else {
      console.log(`⏭️  User există deja: ${userData.username}`);
    }

    // Copiem subcategoriile template pentru fiecare user
    await ensureUserSubcategories(user.id);
  }

  console.log('\n✨ Seed finalizat cu succes!');
}

seed()
  .catch((err) => {
    console.error('❌ Eroare la seed:', err);
    process.exit(1);
  })
  .finally(() => {
    prisma.$disconnect();
  });
