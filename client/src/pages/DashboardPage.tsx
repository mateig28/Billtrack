import { lazy, Suspense, useState } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AddSheet } from '@/components/shell/AddSheet';
import { formatDate } from '@/lib/format';
import { HeroBalance } from '@/components/home/HeroBalance';
import { GoalsCard } from '@/components/home/GoalsCard';
import { RecentCard } from '@/components/home/RecentCard';
import { UpcomingCard } from '@/components/home/UpcomingCard';
import { InsightsCarousel } from '@/components/home/InsightsCarousel';
import { RoastHomeCard } from '@/components/roast/RoastHomeCard';
import { AskCard } from '@/components/home/AskCard';
import { useHomeData, type HomeData } from '@/components/home/useHomeData';

// The chart library is big and sits below the balance, so it must not hold the balance up.
const SpendingDonut = lazy(() => import('@/components/home/SpendingDonut').then((m) => ({ default: m.SpendingDonut })));

function greetingFor(hour: number): string {
  if (hour < 5) return 'Up late';
  if (hour < 12) return 'Morning';
  if (hour < 18) return 'Afternoon';
  return 'Evening';
}

/** One short, honest line about the month, based on in vs out. */
function monthLine(data: HomeData): string {
  if (data.summary.status !== 'ok') return "Here's where your money stands.";
  const { totalIncome: inc, totalExpenses: out } = data.summary.data;
  if (inc === 0 && out === 0) return 'A fresh month. Clean slate, zero regrets.';
  if (inc === 0) return "Money's going out, nothing's come in yet this month.";
  const ratio = out / inc;
  // Rent and bills tend to land before the month's pay does.
  if (ratio >= 0.9 && new Date().getDate() <= 10) return 'Bills land first. The month is still young.';
  if (ratio < 0.6) return 'Spending is well under what came in. Quietly impressive.';
  if (ratio < 0.9) return "You're spending less than you earn. Keep it boring.";
  if (ratio <= 1) return 'Close to the line this month. Easy does it.';
  return 'Out is beating in this month. Worth a look below.';
}

export function DashboardPage() {
  const { user, firstName } = useAuth();
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const monthName = formatDate(now, { month: 'long' });
  const { data, reload, refresh } = useHomeData(month, year);
  const [addOpen, setAddOpen] = useState(false);

  const isBrandNew = data.recent.status === 'ok' && data.recent.data.total === 0;

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <header className="flex flex-col gap-1">
        <span className="label-caps">{formatDate(now, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        <h1 className="font-display-tight text-2xl leading-tight text-text lg:text-3xl">
          {greetingFor(now.getHours())}
          {firstName ? `, ${firstName}` : ''}
        </h1>
        <p className="text-sm text-text-2">{isBrandNew ? 'Welcome to Vireo. Let’s get your first numbers in.' : monthLine(data)}</p>
      </header>

      <HeroBalance
        balance={data.balance}
        summary={data.summary}
        monthName={monthName}
        payday={user?.payday}
        onRetry={reload}
      />

      <AskCard />

      <InsightsCarousel onMoneyMoved={refresh} />

      {isBrandNew && (
        <section className="flex flex-col items-start gap-4 rounded-lg border border-dashed border-border-strong bg-surface p-5 sm:flex-row sm:items-center">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-soft">
            <Sparkles className="size-5.5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="flex flex-1 flex-col gap-1">
            <h2 className="font-display-tight text-xl text-text">Fresh start{firstName ? `, ${firstName}` : ''}.</h2>
            <p className="text-sm text-text-2">
              Log your first expense and Vireo starts drawing the picture. Coffee counts. Tap <span className="font-semibold text-text">+</span> any time.
            </p>
          </div>
          <Button onClick={() => setAddOpen(true)}>
            <Plus /> Add your first one
          </Button>
        </section>
      )}

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-5 lg:items-start lg:gap-6">
        <div className="flex flex-col gap-4 lg:col-span-3 lg:gap-6">
          {!isBrandNew && (
            <Suspense fallback={<Skeleton className="h-96 w-full rounded-lg" />}>
              <SpendingDonut summary={data.summary} monthName={monthName} onRetry={reload} />
            </Suspense>
          )}
          {!isBrandNew && <RecentCard recent={data.recent} onRetry={reload} />}
          {isBrandNew && <UpcomingCard planned={data.planned} />}
        </div>
        <div className="flex flex-col gap-4 lg:col-span-2 lg:gap-6">
          <GoalsCard goals={data.goals} onRetry={reload} />
          {!isBrandNew && <UpcomingCard planned={data.planned} />}
          {!isBrandNew && <RoastHomeCard />}
        </div>
      </div>

      <AddSheet open={addOpen} onOpenChange={setAddOpen} />
    </div>
  );
}
