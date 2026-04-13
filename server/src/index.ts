import express from 'express';
import cors from 'cors';
import path from 'path';
import dotenv from 'dotenv';

import authRoutes from './routes/auth';
import transactionRoutes from './routes/transactions';
import categoryRoutes from './routes/categories';
import budgetRoutes from './routes/budgets';
import goalRoutes from './routes/goals';
import savingsRoutes from './routes/savings';
import analyticsRoutes from './routes/analytics';
import adminRoutes from './routes/admin';

// Încearcă să citească .env din root (monorepo) sau din directorul curent
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config(); // fallback la .env local dacă există

const app = express();
const PORT = process.env.PORT || 3001;
const isProduction = process.env.NODE_ENV === 'production';

// Middleware global
app.use(cors());
app.use(express.json());

// Rute API
app.use('/api/auth', authRoutes);
app.use('/api/finance', transactionRoutes);
app.use('/api/finance', categoryRoutes);
app.use('/api/finance', budgetRoutes);
app.use('/api/finance', goalRoutes);
app.use('/api/finance', savingsRoutes);
app.use('/api/finance', analyticsRoutes);
app.use('/api/admin', adminRoutes);

// În producție: servim fișierele statice ale clientului
if (isProduction) {
  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  app.use(express.static(clientDistPath));

  // Catch-all route pentru SPA — trimite index.html pentru orice rută necunoscută
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

// Error handling middleware global
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Eroare neașteptată:', err);
  res.status(500).json({ error: 'Eroare internă de server' });
});

app.listen(PORT, () => {
  console.log(`Server pornit pe portul ${PORT} (${isProduction ? 'producție' : 'development'})`);
});

export default app;
