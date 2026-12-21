import express from 'express';
import cors from 'cors';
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

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

const app = express();

app.use(cors());
app.set('trust proxy', true);
app.use(express.json({ limit: '1mb' }));

app.use('/api/auth', authRoutes);
app.use('/api/finance', transactionRoutes);
app.use('/api/finance', categoryRoutes);
app.use('/api/finance', budgetRoutes);
app.use('/api/finance', goalRoutes);
app.use('/api/finance', savingsRoutes);
app.use('/api/finance', analyticsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/onboarding', onboardingRoutes);
app.use('/api/demo', demoRoutes);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unexpected error:', err);
  res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
});

export default app;
