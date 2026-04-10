import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';

import path from 'path';

// Încearcă să citească .env din root (monorepo) sau din directorul curent
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

const prisma = new PrismaClient();

// Definim structura datelor default
const defaultCategories = [
  // Cheltuieli
  {
    name: 'Economii',
    type: 'expense',
    icon: '🏦',
    color: '#10B981',
    sortOrder: 1,
    subcategories: [
      { name: 'Laptop', sortOrder: 1 },
      { name: 'Facultate', sortOrder: 2 },
      { name: 'Fond urgență', sortOrder: 3 },
      { name: 'Altele', sortOrder: 99 },
    ],
  },
  {
    name: 'Liber',
    type: 'expense',
    icon: '🎉',
    color: '#F59E0B',
    sortOrder: 2,
    subcategories: [
      { name: 'Ieșiri', sortOrder: 1 },
      { name: 'Mâncare/Cafea', sortOrder: 2 },
      { name: 'Haine', sortOrder: 3 },
      { name: 'Entertainment', sortOrder: 4 },
      { name: 'Altele', sortOrder: 99 },
    ],
  },
  {
    name: 'Investiție în mine',
    type: 'expense',
    icon: '🚀',
    color: '#6366F1',
    sortOrder: 3,
    subcategories: [
      { name: 'Cursuri', sortOrder: 1 },
      { name: 'Cărți', sortOrder: 2 },
      { name: 'Tools/Software', sortOrder: 3 },
      { name: 'Networking', sortOrder: 4 },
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

const defaultUsers = [
  { username: 'mg', password: 'mgadmin', role: 'admin' },
  { username: 'guest', password: 'guestbill', role: 'guest' },
];

async function seed() {
  console.log('🌱 Pornind seed...');

  // Creăm userii (idempotent — verifică dacă există deja)
  for (const userData of defaultUsers) {
    const existing = await prisma.user.findUnique({ where: { username: userData.username } });

    if (!existing) {
      const passwordHash = await bcrypt.hash(userData.password, 10);
      await prisma.user.create({
        data: {
          username: userData.username,
          passwordHash,
          role: userData.role,
        },
      });
      console.log(`✅ User creat: ${userData.username} (${userData.role})`);
    } else {
      console.log(`⏭️  User există deja: ${userData.username}`);
    }
  }

  // Creăm categoriile și subcategoriile default (idempotent)
  for (const categoryData of defaultCategories) {
    const { subcategories, ...catFields } = categoryData;

    // Upsert pe combinația name + type
    const existing = await prisma.category.findFirst({
      where: { name: catFields.name, type: catFields.type },
    });

    let category;
    if (!existing) {
      category = await prisma.category.create({
        data: { ...catFields, isDefault: true },
      });
      console.log(`✅ Categorie creată: ${category.name} (${category.type})`);
    } else {
      category = existing;
      console.log(`⏭️  Categorie există deja: ${existing.name}`);
    }

    // Creăm subcategoriile dacă nu există
    for (const subData of subcategories) {
      const existingSub = await prisma.subcategory.findFirst({
        where: { name: subData.name, categoryId: category.id },
      });

      if (!existingSub) {
        await prisma.subcategory.create({
          data: {
            name: subData.name,
            categoryId: category.id,
            sortOrder: subData.sortOrder,
          },
        });
        console.log(`  ✅ Subcategorie creată: ${subData.name}`);
      } else {
        console.log(`  ⏭️  Subcategorie există deja: ${subData.name}`);
      }
    }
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
