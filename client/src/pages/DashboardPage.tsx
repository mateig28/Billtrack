import { lazy, Suspense, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Plus, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { WhenVisible } from '@/components/ui/when-visible';
import { lazySheet } from '@/lib/lazy-sheet';
import { formatDate } from '@/lib/format';
import { HeroBalance } from '@/components/home/HeroBalance';
import { GoalsCard } from '@/components/home/GoalsCard';
import { RecentCard } from '@/components/home/RecentCard';
import { UpcomingCard } from '@/components/home/UpcomingCard';
import { InsightsCarousel } from '@/components/home/InsightsCarousel';
import { RoastHomeCard } from '@/components/roast/RoastHomeCard';
import { AskCard } from '@/components/home/AskCard';
import { BudgetsCard, GuardCard, LogCard, PersonalizeOffer, SafeCard, SubscriptionsCard } from '@/components/home/FocusCards';
import api, { apiErrorMessage } from '@/lib/api';
import { DEFAULT_LAYOUT, type HomeCardId } from '@/lib/personalize';
import { cn } from '@/lib/utils';
import type { User } from '@/types';
import { useHomeData, type HomeData } from '@/components/home/useHomeData';

const AddSheet = lazySheet(() => import('@/components/shell/AddSheet').then((m) => m.AddSheet));
// The chart library is big and sits below the balance, so it only loads when you get near it.
const SpendingDonut = lazy(() => import('@/components/home/SpendingDonut').then((m) => ({ default: m.SpendingDonut })));

// Friends, challenges, auto-save and the week ahead: each shows only when it has something to say.
const FriendsHomeCards = lazy(() => import('@/components/friends/FriendsHomeCards').then((m) => ({ default: m.FriendsHomeCards })));
const ActiveChallengeCard = lazy(() => import('@/components/challenges/ActiveChallengeCard').then((m) => ({ default: m.ActiveChallengeCard })));
const AutoSavedCard = lazy(() => import('@/components/autosave/AutoSavedCard').then((m) => ({ default: m.AutoSavedCard })));
const NextDaysStrip = lazy(() => import('@/components/calendar/NextDaysStrip').then((m) => ({ default: m.NextDaysStrip })));

/** Pointless without a transaction to show. */
const NEEDS_HISTORY: HomeCardId[] = ['spending', 'recent', 'roast'];
/** Sections that go in the wide column on desktop. */
const WIDE: HomeCardId[] = ['spending', 'recent'];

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
  const { user, firstName, setUserData } = useAuth();
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const monthName = formatDate(now, { month: 'long' });
  const { data, reload, refresh } = useHomeData(month, year);
  const [addOpen, setAddOpen] = useState(false);

  const isBrandNew = data.recent.status === 'ok' && data.recent.data.total === 0;

  const preferences = user?.preferences;
  const layout = preferences?.homeLayout ?? DEFAULT_LAYOUT;
  const cards: Record<HomeCardId, ReactNode> = {
    ask: <AskCard />,
    log: <LogCard logging={preferences?.logging ?? null} onAdd={() => setAddOpen(true)} />,
    guard: <GuardCard />,
    safe: <SafeCard />,
    subscriptions: <SubscriptionsCard />,
    budgets: <BudgetsCard month={month} year={year} struggles={preferences?.struggles ?? []} />,
    insights: <InsightsCarousel onMoneyMoved={refresh} />,
    spending: (
      <WhenVisible fallback={<Skeleton className="h-96 w-full rounded-lg" />}>
        <Suspense fallback={<Skeleton className="h-96 w-full rounded-lg" />}>
          <SpendingDonut summary={data.summary} monthName={monthName} onRetry={reload} />
        </Suspense>
      </WhenVisible>
    ),
    recent: <RecentCard recent={data.recent} onRetry={reload} />,
    goals: <GoalsCard goals={data.goals} onRetry={reload} />,
    upcoming: <UpcomingCard planned={data.planned} />,
    roast: <RoastHomeCard />,
  };
  // What someone cares about most leads; the usual sections follow in two columns.
  const split = layout.indexOf('insights');
  const lead = layout.slice(0, split);
  const rest = layout.slice(split + 1).filter((id) => !isBrandNew || !NEEDS_HISTORY.includes(id));
  const left = rest.filter((id) => (isBrandNew ? id === 'upcoming' : WIDE.includes(id)));
  const right = rest.filter((id) => !left.includes(id));

  const offer = !!user && !user.isDemo && !preferences?.completedAt && !preferences?.offerDismissedAt;
  const dismissOffer = () => {
    api
      .post<User>('/onboarding/later')
      .then((res) => setUserData(res.data))
      .catch((err) => toast.error(apiErrorMessage(err)));
  };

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

      {offer && <PersonalizeOffer onLater={dismissOffer} />}

      <div className="grid gap-4 md:grid-cols-2 lg:gap-6">
        {lead.map((id, i) => (
          <div key={id} data-home-card={id} className={cn('min-w-0 [&>section]:h-full', i === lead.length - 1 && lead.length % 2 === 1 && 'md:col-span-2')}>
            {cards[id]}
          </div>
        ))}
      </div>

      <div data-home-card="insights" className="empty:hidden">
        {cards.insights}
      </div>

      <Suspense fallback={null}>
        <div className="grid items-start gap-4 empty:hidden md:grid-cols-2 lg:gap-6 [&>*]:min-w-0">
          <FriendsHomeCards />
          <ActiveChallengeCard />
          <AutoSavedCard />
        </div>
        {!isBrandNew && <NextDaysStrip />}
      </Suspense>

      {isBrandNew && !lead.includes('log') && (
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
        {[left, right].map((column, i) => (
          <div key={i} className={cn('flex flex-col gap-4 empty:hidden lg:gap-6', i === 0 ? 'lg:col-span-3' : 'lg:col-span-2')}>
            {column.map((id) => (
              <div key={id} data-home-card={id} className="min-w-0">
                {cards[id]}
              </div>
            ))}
          </div>
        ))}
      </div>

      <AddSheet open={addOpen} onOpenChange={setAddOpen} />
    </div>
  );
}
