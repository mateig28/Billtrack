import { z } from 'zod';
import { prisma } from '../db';
import { aiObject } from '../ai/generate';
import { cacheKey } from '../ai/cache';
import { DEMO_TEMPLATE_VERSION } from '../demo/ai-cache';
import { merchantKey } from './normalize';
import { AiError, toAiError } from '../ai/errors';

export interface CategorizeItem {
  merchantKey: string;
  type: 'income' | 'expense';
  /** One or two raw descriptions, for context */
  samples: string[];
}

export interface Suggestion {
  merchantKey: string;
  categoryId: string;
  categoryName: string;
  confidence: number;
  cleanName: string;
  /** where the suggestion came from */
  via: 'rule' | 'ai' | 'keywords';
}

// Keyword fallback (no AI). Order matters: more specific first.
const KEYWORDS: Array<[string, 'income' | 'expense', RegExp]> = [
  ['Food Delivery', 'expense', /\b(glovo|glovio|wolt|uber ?eats|bolt ?food|deliveroo|just ?eat|foodpanda|tazz|quickbite|dashly|delivery)\b/i],
  ['Subscriptions', 'expense', /\b(spotify|netflix|youtube|prime|disney|icloud|cloud|tunely|flixbox|subscription|mobi|vodafone|orange|digi|telekom|phone plan)\b/i],
  ['Tech & Gaming', 'expense', /\b(steam|playstation|psn|xbox|nintendo|game|gamevault|google ?play|app ?store|tech|electronics)\b/i],
  ['Clothes & Sneakers', 'expense', /\b(zara|h&m|nike|adidas|sneaker|sole|shoes|apparel|fashion|pull ?bear|bershka)\b/i],
  ['Groceries', 'expense', /\b(market|mart|grocer|supermarket|lidl|kaufland|carrefour|aldi|tesco|spar|penny|mega ?image|corner shop|kiosk|freshmart)\b/i],
  ['Eating Out', 'expense', /\b(caf[eé]|coffee|bakery|restaurant|bistro|burger|pizza|noodle|sushi|bar|pub|tea|mcdonald|kfc|starbucks|kebab|mocha|lunch)\b/i],
  ['Transport', 'expense', /\b(uber|bolt|metro|bus|train|rail|taxi|fuel|petrol|parking|transit|stb|cfr)\b/i],
  ['Entertainment', 'expense', /\b(cinema|ticket|concert|movie|theatre|theater|club|vinyl|museum|bowling)\b/i],
  ['Education', 'expense', /\b(book|bookish|school|course|udemy|coursera|university|paper|print)\b/i],
  ['Health & Fitness', 'expense', /\b(gym|fitness|pharma|pharmacy|sport|clinic|dent|pulsegym)\b/i],
  ['Personal Care', 'expense', /\b(barber|salon|cosmetic|skincare|beauty|laundry|glow)\b/i],
  ['Travel', 'expense', /\b(air|ryanair|wizz|hotel|airbnb|booking|hostel|flight)\b/i],
  ['Shopping', 'expense', /\b(amazon|emag|store|shop|marketplace|ikea|temu|shein|decathlon)\b/i],
  ['Gifts', 'expense', /\bgift\b/i],
  ['Allowance', 'income', /\b(allowance|pocket money|mom|dad|parents)\b/i],
  ['Part-time Job', 'income', /\b(salary|payroll|wage|shift|employer|salariu)\b/i],
  ['Refunds', 'income', /\b(refund|reversal|cashback|chargeback)\b/i],
  ['Gifts', 'income', /\b(gift|birthday)\b/i],
  ['Side Hustle', 'income', /\b(invoice|freelance|commission|sold|vinted|olx)\b/i],
];

function titleCase(key: string): string {
  return key.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bAnd\b/g, '&');
}

/** Cleanest display name we can guess without AI: the description minus card noise, in title case. */
export function fallbackCleanName(sample: string, key: string): string {
  const cleaned = sample
    .replace(/\*+/g, ' ')
    .replace(/\b(PENDING|CARD|POS|CONTACTLESS|VISA|MASTERCARD)\b/gi, ' ')
    .replace(/\s\d{3,}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = cleaned.length >= 2 && cleaned.length <= 40 ? cleaned : titleCase(key);
  return base === base.toUpperCase() ? titleCase(base.toLowerCase()) : base;
}

type Cat = { id: string; name: string; type: string };

function keywordGuess(item: CategorizeItem, cats: Cat[]): Suggestion {
  const text = `${item.merchantKey} ${item.samples.join(' ')}`;
  const hit = KEYWORDS.find(([, type, re]) => type === item.type && re.test(text));
  const fallbackName = item.type === 'income' ? 'Other Income' : 'Other';
  const cat = cats.find((c) => c.type === item.type && c.name === (hit?.[0] ?? fallbackName)) ?? cats.find((c) => c.type === item.type)!;
  return {
    merchantKey: item.merchantKey,
    categoryId: cat.id,
    categoryName: cat.name,
    confidence: hit ? 0.6 : 0.2,
    cleanName: fallbackCleanName(item.samples[0] ?? item.merchantKey, item.merchantKey),
    via: 'keywords',
  };
}

const aiSchema = z.object({
  results: z.array(
    z.object({
      merchantKey: z.string(),
      category: z.string(),
      confidence: z.number().min(0).max(1),
      cleanName: z.string().max(60),
    }),
  ),
});

/**
 * Suggest a category for each unique merchant: the user's remembered rules first, then AI (batches of ≤150),
 * falling back to keyword rules when the AI is busy or unavailable.
 */
export async function categorize(userId: string, items: CategorizeItem[]): Promise<{ suggestions: Suggestion[]; aiUsed: boolean; aiError: AiError | null }> {
  const cats = await prisma.category.findMany({ select: { id: true, name: true, type: true }, orderBy: { sortOrder: 'asc' } });
  const rules = await prisma.merchantRule.findMany({ where: { userId, pattern: { in: items.map((i) => i.merchantKey) } }, include: { category: true } });
  const ruleMap = new Map(rules.map((r) => [r.pattern, r]));

  const out = new Map<string, Suggestion>();
  const unknown: CategorizeItem[] = [];
  for (const item of items) {
    const rule = ruleMap.get(item.merchantKey);
    if (rule && rule.category.type === item.type) {
      out.set(`${item.type}:${item.merchantKey}`, {
        merchantKey: item.merchantKey,
        categoryId: rule.categoryId,
        categoryName: rule.category.name,
        confidence: 1,
        cleanName: fallbackCleanName(item.samples[0] ?? item.merchantKey, item.merchantKey),
        via: 'rule',
      });
    } else unknown.push(item);
  }

  let aiUsed = false;
  let aiError: AiError | null = null;
  const categoryList = ['expense', 'income']
    .map((t) => `${t}: ${cats.filter((c) => c.type === t).map((c) => c.name).join(', ')}`)
    .join('\n');

  // Demo visitors share saved answers per shop, so the sample statement and receipt need no live call.
  // The key covers the exact text the AI saw, so only identical input gets the same answer.
  const demo = unknown.length ? (await prisma.user.findUnique({ where: { id: userId }, select: { isDemo: true } }))?.isDemo === true : false;
  const demoKey = (item: CategorizeItem) => cacheKey(`demo:v${DEMO_TEMPLATE_VERSION}:category`, [categoryList, item.type, item.merchantKey, item.samples.slice(0, 2)]);
  if (demo) {
    // A shop already in the demo's history keeps its category.
    const history = await prisma.transaction.findMany({ where: { userId, merchant: { not: null } }, select: { merchant: true, type: true, categoryId: true }, orderBy: { date: 'asc' } });
    const known = new Map(history.map((t) => [`${t.type}:${merchantKey(t.merchant!)}`, t.categoryId]));
    for (let i = unknown.length - 1; i >= 0; i--) {
      const item = unknown[i];
      const found = cats.find((c) => c.id === known.get(`${item.type}:${item.merchantKey}`));
      if (!found) continue;
      out.set(`${item.type}:${item.merchantKey}`, { merchantKey: item.merchantKey, categoryId: found.id, categoryName: found.name, confidence: 1, cleanName: fallbackCleanName(item.samples[0] ?? item.merchantKey, item.merchantKey), via: 'rule' });
      unknown.splice(i, 1);
    }
    const saved = await prisma.aiCache.findMany({ where: { key: { in: unknown.map(demoKey) } } });
    const byKey = new Map(saved.map((s) => [s.key, s.response as { category: string; confidence: number; cleanName: string }]));
    for (let i = unknown.length - 1; i >= 0; i--) {
      const item = unknown[i];
      const hit = byKey.get(demoKey(item));
      const found = hit && cats.find((c) => c.type === item.type && c.name === hit.category);
      if (!hit || !found) continue;
      out.set(`${item.type}:${item.merchantKey}`, { merchantKey: item.merchantKey, categoryId: found.id, categoryName: found.name, confidence: hit.confidence, cleanName: hit.cleanName, via: 'ai' });
      unknown.splice(i, 1);
      aiUsed = true;
    }
  }

  for (let i = 0; i < unknown.length && !aiError; i += 150) {
    const batch = unknown.slice(i, i + 150);
    try {
      const { object } = await aiObject({
        feature: 'import-categorize',
        schema: aiSchema,
        system:
          'You categorize bank transactions for a budgeting app used by 16–22 year olds. ' +
          'For each item pick exactly one category name from the list for its type (expense or income). ' +
          'cleanName is a short, human display name for the merchant (e.g. "UBER *EATS PENDING" → "Uber Eats", "Top-Up by *4821" → "Top-up"). ' +
          'confidence is 0–1: below 0.7 when you are guessing. Return one result per input merchantKey, unchanged.',
        prompt: `Categories:\n${categoryList}\n\nItems (JSON):\n${JSON.stringify(batch.map((b) => ({ merchantKey: b.merchantKey, type: b.type, samples: b.samples.slice(0, 2) })))}`,
        cacheInput: { v: 1, categories: categoryList, items: batch.map((b) => [b.type, b.merchantKey, b.samples.slice(0, 2)]) },
        cacheTtlMs: 30 * 24 * 3_600_000,
        timeoutMs: 15_000,
        maxTotalMs: 22_000,
      });
      aiUsed = true;
      const byKey = new Map(object.results.map((r) => [r.merchantKey, r]));
      const toSave: { key: string; feature: string; response: { category: string; confidence: number; cleanName: string } }[] = [];
      for (const item of batch) {
        const r = byKey.get(item.merchantKey);
        const cat = r && cats.find((c) => c.type === item.type && c.name.toLowerCase() === r.category.toLowerCase());
        if (r && cat) {
          out.set(`${item.type}:${item.merchantKey}`, {
            merchantKey: item.merchantKey,
            categoryId: cat.id,
            categoryName: cat.name,
            confidence: Math.round(r.confidence * 100) / 100,
            cleanName: r.cleanName.trim() || fallbackCleanName(item.samples[0] ?? '', item.merchantKey),
            via: 'ai',
          });
          if (demo) {
            const s = out.get(`${item.type}:${item.merchantKey}`)!;
            toSave.push({ key: demoKey(item), feature: 'demo', response: { category: cat.name, confidence: s.confidence, cleanName: s.cleanName } });
          }
        }
      }
      // A shop the AI skipped gets the keyword guess saved, or every visitor would ask about it again.
      if (demo) {
        for (const item of batch.filter((i) => !out.has(`${i.type}:${i.merchantKey}`))) {
          const g = keywordGuess(item, cats);
          toSave.push({ key: demoKey(item), feature: 'demo', response: { category: g.categoryName, confidence: g.confidence, cleanName: g.cleanName } });
        }
      }
      if (toSave.length) await prisma.aiCache.createMany({ data: toSave, skipDuplicates: true }).catch((err) => console.error('Demo category cache write failed:', err));
    } catch (err) {
      aiError = toAiError(err);
    }
  }

  for (const item of items) {
    const k = `${item.type}:${item.merchantKey}`;
    if (!out.has(k)) out.set(k, keywordGuess(item, cats));
  }
  return { suggestions: items.map((i) => out.get(`${i.type}:${i.merchantKey}`)!), aiUsed, aiError };
}

/** Remember the user's choice: next time this merchant goes straight to that category. */
export async function rememberMerchant(userId: string, merchantKey: string, categoryId: string): Promise<void> {
  await prisma.merchantRule.upsert({
    where: { userId_pattern: { userId, pattern: merchantKey } },
    create: { userId, pattern: merchantKey, categoryId },
    update: { categoryId },
  });
}
