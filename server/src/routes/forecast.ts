import { Router } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth';
import { dateField, MAX_AMOUNT } from '../lib/fields';
import { handle, parseOr400, z } from '../lib/http';
import { money } from '../lib/money';
import { assessPurchase, dayKey, HORIZON } from '../engine/forecast';
import { loadForecast, type Forecast } from '../engine/context';

const router = Router();

const eventOut = (e: Forecast['events'][number]) => ({ date: dayKey(e.date), name: e.name, amount: e.amount, kind: e.kind });

// GET /api/forecast — the next 90 days and what's safe to spend until money next arrives
router.get(
  '/',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const f = await loadForecast(req.user!.userId);
    res.json({
      today: dayKey(f.today),
      balance: f.balance,
      days: f.points,
      events: f.events.map(eventOut),
      lowest: f.lowest,
      nextIncomeDate: dayKey(f.nextIncomeDate),
      daysToIncome: f.daysToIncome,
      safeToSpend: f.safeToSpend,
      perDay: f.perDay,
      buffer: f.buffer,
      dailySpend: f.dailySpend,
      dailyIncome: f.dailyIncome,
      monthlyNet: f.monthlyNet,
      enoughData: f.enoughData,
    });
  }),
);

const affordSchema = z.object({
  amount: z.number({ error: 'Enter a price' }).positive('The price should be more than zero').max(MAX_AMOUNT, 'That price is too large'),
  date: dateField().optional(),
});

export const VERDICT_TITLES = { comfortable: 'Yes, comfortably', tight: 'Yes, but tight', not_yet: 'Not yet' } as const;

// POST /api/forecast/afford { amount, date? } — can this purchase fit?
router.post(
  '/afford',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(affordSchema, req.body, res);
    if (!body) return;
    const f = await loadForecast(req.user!.userId);
    const wanted = body.date ? Math.round((body.date.getTime() - f.today.getTime()) / 86_400_000) : 0;
    const day = Math.min(HORIZON, Math.max(0, wanted));
    const result = assessPurchase({ points: f.points, amount: body.amount, day, buffer: f.buffer, monthlyNet: f.monthlyNet, goals: f.goals });

    const cur = f.user.currency;
    const low = money(result.lowest.balance, cur, 0);
    const message =
      result.verdict === 'comfortable'
        ? `Your lowest point would still be ${low}. Go for it.`
        : result.verdict === 'tight'
          ? result.lowest.balance < f.buffer
            ? `You can, but you'd dip to ${low}. That's under your ${money(f.buffer, cur, 0)} cushion.`
            : `The money is there, but it slows down what you're saving for.`
          : `This would take you to ${low}. Give it some time.`;

    res.json({
      verdict: result.verdict,
      title: VERDICT_TITLES[result.verdict],
      message,
      lowest: result.lowest,
      comfortableFrom: result.comfortableFrom,
      goalImpacts: result.goalImpacts.slice(0, 2),
      days: result.points,
    });
  }),
);

export default router;
