import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

const prisma = new PrismaClient();

// Template categories and subcategories (userId=null = global template)
const defaultCategories = [
  // Expenses
  {
    name: 'Free spending',
    type: 'expense',
    icon: '🎉',
    color: '#F59E0B',
    sortOrder: 1,
    subcategories: [
      { name: 'Going out', sortOrder: 1 },
      { name: 'Food/Coffee', sortOrder: 2 },
      { name: 'Clothes', sortOrder: 3 },
      { name: 'Entertainment', sortOrder: 4 },
      { name: 'Transport', sortOrder: 5 },
      { name: 'Other', sortOrder: 99 },
    ],
  },
  {
    name: 'Invest in myself',
    type: 'expense',
    icon: '🚀',
    color: '#6366F1',
    sortOrder: 2,
    subcategories: [
      { name: 'Courses', sortOrder: 1 },
      { name: 'Books', sortOrder: 2 },
      { name: 'Tools/Software', sortOrder: 3 },
      { name: 'Networking', sortOrder: 4 },
      { name: 'Other', sortOrder: 99 },
    ],
  },
  {
    name: 'Essentials',
    type: 'expense',
    icon: '🏠',
    color: '#64748B',
    sortOrder: 3,
    subcategories: [
      { name: 'Rent', sortOrder: 1 },
      { name: 'Utilities', sortOrder: 2 },
      { name: 'Health', sortOrder: 3 },
      { name: 'Phone/Internet', sortOrder: 4 },
      { name: 'Other', sortOrder: 99 },
    ],
  },
  // Income
  {
    name: 'Recurring',
    type: 'income',
    icon: '💰',
    color: '#22C55E',
    sortOrder: 1,
    subcategories: [
      { name: 'Internship', sortOrder: 1 },
      { name: 'Allowance', sortOrder: 2 },
      { name: 'Salary', sortOrder: 3 },
      { name: 'Other', sortOrder: 99 },
    ],
  },
  {
    name: 'Occasional',
    type: 'income',
    icon: '🎁',
    color: '#3B82F6',
    sortOrder: 2,
    subcategories: [
      { name: 'Gifts', sortOrder: 1 },
      { name: 'Freelancing', sortOrder: 2 },
      { name: 'Sales', sortOrder: 3 },
      { name: 'Other', sortOrder: 99 },
    ],
  },
];

const defaultUsers = [
  { username: 'mg', password: 'mgadmin', role: 'admin' },
  { username: 'guest', password: 'guestbill', role: 'guest' },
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

  // Create/update the template categories and subcategories
  for (const categoryData of defaultCategories) {
    const { subcategories, ...catFields } = categoryData;

    let category = await prisma.category.findFirst({
      where: { name: catFields.name, type: catFields.type },
    });

    if (!category) {
      category = await prisma.category.create({
        data: { ...catFields, isDefault: true },
      });
      console.log(`✅ Category created: ${category.name} (${category.type})`);
    } else {
      console.log(`⏭️  Category already exists: ${category.name}`);
    }

    // Create template subcategories (userId=null) if missing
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
        console.log(`  ✅ Template subcategory created: ${subData.name}`);
      }
    }
  }

  // Create the users and copy subcategories for them
  for (const userData of defaultUsers) {
    let user = await prisma.user.findUnique({ where: { username: userData.username } });

    if (!user) {
      const passwordHash = await bcrypt.hash(userData.password, 10);
      user = await prisma.user.create({
        data: { username: userData.username, passwordHash, role: userData.role },
      });
      console.log(`✅ User creat: ${userData.username} (${userData.role})`);
    } else {
      console.log(`⏭️  User already exists: ${userData.username}`);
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
