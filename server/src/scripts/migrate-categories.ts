// Idempotent migration: legacy (pre-Vireo) categories → the English Vireo category tree.
// Usage (from server/): npx ts-node src/scripts/migrate-categories.ts [--dry-run]
// Never run this against the `baseline` schema (the frozen original app).
import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import path from 'path';
import { CATEGORY_TREE, LEGACY_CATEGORY_MAP, legacyKey } from '../categories';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

if ((process.env.DATABASE_URL ?? '').includes('schema=baseline')) {
  throw new Error('Refusing to run against the baseline schema.');
}

const dryRun = process.argv.includes('--dry-run');
const prisma = new PrismaClient();

async function main() {
  // 1. Make sure every Vireo category exists with the right icon, color and order.
  const target = new Map<string, string>(); // `${type}:${name}` -> id
  for (const def of CATEGORY_TREE) {
    const existing = await prisma.category.findFirst({ where: { name: def.name, type: def.type } });
    if (dryRun) {
      target.set(`${def.type}:${def.name}`, existing?.id ?? `(new) ${def.name}`);
      continue;
    }
    const cat = existing
      ? await prisma.category.update({
          where: { id: existing.id },
          data: { icon: def.icon, color: def.color, sortOrder: def.sortOrder, isDefault: true },
        })
      : await prisma.category.create({ data: { ...def, isDefault: true } });
    target.set(`${def.type}:${def.name}`, cat.id);
  }

  // 2. Move everything that hangs off legacy categories onto the new ones.
  const all = await prisma.category.findMany({ include: { subcategories: true } });
  const legacy = all.filter((c) => LEGACY_CATEGORY_MAP[legacyKey(c.type, c.name)] !== undefined && !target.has(`${c.type}:${c.name}`));

  const resolve = (type: string, parentName: string, subName?: string | null) => {
    const name = (subName && LEGACY_CATEGORY_MAP[legacyKey(type, parentName, subName)]) || LEGACY_CATEGORY_MAP[legacyKey(type, parentName)];
    const id = target.get(`${type}:${name}`);
    if (!id) throw new Error(`No target category for ${type}:${parentName}/${subName ?? ''}`);
    return { id, name };
  };

  let movedTx = 0, movedBudgets = 0, mergedBudgets = 0;
  for (const cat of legacy) {
    const subNames = new Map(cat.subcategories.map((s) => [s.id, s.name]));

    const txs = await prisma.transaction.findMany({ where: { categoryId: cat.id }, select: { id: true, subcategoryId: true } });
    for (const tx of txs) {
      const dest = resolve(cat.type, cat.name, tx.subcategoryId ? subNames.get(tx.subcategoryId) : null);
      if (!dryRun) await prisma.transaction.update({ where: { id: tx.id }, data: { categoryId: dest.id, subcategoryId: null } });
      movedTx++;
    }

    const budgets = await prisma.monthlyBudget.findMany({ where: { categoryId: cat.id } });
    for (const b of budgets) {
      const dest = resolve(cat.type, cat.name);
      const clash = await prisma.monthlyBudget.findFirst({
        where: { categoryId: dest.id, month: b.month, year: b.year, userId: b.userId },
      });
      if (dryRun) { clash ? mergedBudgets++ : movedBudgets++; continue; }
      if (clash) {
        await prisma.monthlyBudget.update({ where: { id: clash.id }, data: { amount: clash.amount + b.amount } });
        await prisma.monthlyBudget.delete({ where: { id: b.id } });
        mergedBudgets++;
      } else {
        await prisma.monthlyBudget.update({ where: { id: b.id }, data: { categoryId: dest.id } });
        movedBudgets++;
      }
    }

    if (!dryRun) {
      const subIds = cat.subcategories.map((s) => s.id);
      await prisma.savingGoal.updateMany({ where: { linkedSubcategoryId: { in: subIds } }, data: { linkedSubcategoryId: null } });
      await prisma.transaction.updateMany({ where: { subcategoryId: { in: subIds } }, data: { subcategoryId: null } });
      await prisma.subcategory.deleteMany({ where: { categoryId: cat.id } });
      await prisma.category.delete({ where: { id: cat.id } });
    }
  }

  console.log(
    `${dryRun ? '[dry run] ' : ''}Categories ready: ${CATEGORY_TREE.length}. Legacy categories migrated: ${legacy.length}. ` +
      `Transactions moved: ${movedTx}. Budgets moved: ${movedBudgets}, merged: ${mergedBudgets}.`,
  );
}

main()
  .catch((err) => {
    console.error('Category migration failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
