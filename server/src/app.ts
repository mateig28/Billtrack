import express from 'express';
import dotenv from 'dotenv';
import path from 'path';

import authRoutes from './routes/auth';
import transactionRoutes from './routes/transactions';
import categoryRoutes from './routes/categories';
import budgetRoutes from './routes/budgets';
import goalRoutes from './routes/goals';
import savingsRoutes from './routes/savings';
import analyticsRoutes from './routes/analytics';
import adminRoutes from './routes/admin';
import onboardingRoutes from './routes/onboarding';
import demoRoutes from './routes/demo';
import aiRoutes from './routes/ai';
import importRoutes from './routes/import';
import snapRoutes from './routes/snap';
import futureRoutes from './routes/future';
import chatRoutes from './routes/chat';
import forecastRoutes from './routes/forecast';
import wishlistRoutes from './routes/wishlist';
import subscriptionRoutes from './routes/subscriptions';
import insightRoutes from './routes/insights';
import roastRoutes from './routes/roast';
import socialRoutes from './routes/social';
import voiceRoutes from './routes/voice';
import challengeRoutes from './routes/challenges';
import autosaveRoutes from './routes/autosave';
import notificationRoutes from './routes/notifications';
import calendarRoutes from './routes/calendar';
import monthlyReportRoutes from './routes/monthlyReport';
import undoRoutes from './routes/undo';
import recurringRoutes, { cronRouter, lazyRecurring } from './routes/recurring';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(express.json({ limit: '4mb' }));

app.use('/api/auth', authRoutes);
app.use('/api/finance', lazyRecurring);
app.use('/api/finance', transactionRoutes);
app.use('/api/finance', categoryRoutes);
app.use('/api/finance', budgetRoutes);
app.use('/api/finance', goalRoutes);
app.use('/api/finance', savingsRoutes);
app.use('/api/finance', analyticsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/onboarding', onboardingRoutes);
app.use('/api/demo', demoRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/recurring', recurringRoutes);
app.use('/api/import', importRoutes);
app.use('/api/snap', snapRoutes);
app.use('/api/cron', cronRouter);
app.use('/api/future', futureRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/forecast', forecastRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/insights', insightRoutes);
app.use('/api/roast', roastRoutes);

app.use('/api/social', socialRoutes);
app.use('/api/voice', voiceRoutes);
app.use('/api/challenges', challengeRoutes);
app.use('/api/autosave', autosaveRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/reports', monthlyReportRoutes);
app.use('/api/undo', undoRoutes);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'There’s nothing at this address.' });
});

app.use((err: Error & { status?: number; type?: string }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  // Broken JSON or an oversized upload: the sender's mistake. Not logged, because the error carries the raw body.
  if (err.type?.startsWith('entity.') || err.type?.startsWith('encoding.')) {
    res.status(err.status ?? 400).json({ error: err.type === 'entity.too.large' ? 'That’s too big to send. Try a smaller file.' : 'We couldn’t read that request.' });
    return;
  }
  console.error('Unexpected error:', err);
  res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
});

export default app;
