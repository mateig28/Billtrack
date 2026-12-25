import { lazy, Suspense, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { ChevronDown } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { AgendaCard } from '@/components/home/AgendaCard';
import { AskCard } from '@/components/home/AskCard';
import { BudgetsCard, GuardCard, LogCard, PersonalizeOffer, SubscriptionsCard } from '@/components/home/FocusCards';
import { FriendsCard } from '@/components/home/FriendsCard';
import { GoalsCard } from '@/components/home/GoalsCard';
import { HeroBalance } from '@/components/home/HeroBalance';
import { InsightsCarousel } from '@/components/home/InsightsCarousel';
import { RecentCard } from '@/components/home/RecentCard';
import { StartChecklist } from '@/components/home/StartChecklist';
import { useHomeData, type HomeData } from '@/components/home/useHomeData';
import { RoastHomeCard } from '@/components/roast/RoastHomeCard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { WhenVisible } from '@/components/ui/when-visible';
import api, { apiErrorMessage } from '@/lib/api';
import { useDismissed } from '@/lib/dismissed';
import { formatDate } from '@/lib/format';
import { lazySheet } from '@/lib/lazy-sheet';
import { DEFAULT_LAYOUT, type HomeCardId } from '@/lib/personalize';
import { cn } from '@/lib/utils';
import type { User } from '@/types';

const AddSheet = lazySheet(() => import('@/components/shell/AddSheet').then((m) => m.AddSheet));
// The chart library is big and sits below the balance, so it only loads when you get near it.
const SpendingDonut = lazy(() => import('@/components/home/SpendingDonut').then((m) => ({ default: m.SpendingDonut })));

/** Pointless without a transaction to show. */
const NEEDS_HISTORY: HomeCardId[] = ['spending', 'recent', 'roast'];
/** Sections that go in the wide column on desktop. */
const WIDE: HomeCardId[] = ['spending', 'recent'];
/** Nice to have: on phones these wait behind "More of your month". */
const EXTRA: HomeCardId[] = ['spending', 'roast'];
const MORE_KEY = 'vireo_home_more';

function readMore(): boolean {
  try {
    return localStorage.getItem(MORE_KEY) === '1';
  } catch {
    return false;
  }
}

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
  return 'More went out than came in this month. Worth a look below.';
}

export function DashboardPage() {
  const { user, firstName, setUserData } = useAuth();
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const monthName = formatDate(now, { month: 'long' });
  const { data, reload } = useHomeData(month, year);
  const [addOpen, setAddOpen] = useState(false);
  const [more, setMore] = useState(readMore);
  const checklist = useDismissed('start');

  const isBrandNew = data.recent.status === 'ok' && data.recent.data.total === 0;

  const preferences = user?.preferences;
  const layout = preferences?.homeLayout ?? DEFAULT_LAYOUT;
  const cards: Partial<Record<HomeCardId, ReactNode>> = {
    ask: <AskCard />,
    log: <LogCard logging={preferences?.logging ?? null} onAdd={() => setAddOpen(true)} />,
    guard: <GuardCard />,
    subscriptions: <SubscriptionsCard />,
    budgets: <BudgetsCard month={month} year={year} struggles={preferences?.struggles ?? []} />,
    spending: (
      <WhenVisible fallback={<Skeleton className="h-96 w-full rounded-lg" />}>
        <Suspense fallback={<Skeleton className="h-96 w-full rounded-lg" />}>
          <SpendingDonut summary={data.summary} monthName={monthName} onRetry={reload} />
        </Suspense>
      </WhenVisible>
    ),
    recent: <RecentCard recent={data.recent} onRetry={reload} />,
    goals: <GoalsCard goals={data.goals} challenge={data.challenge} autosave={data.autosave} onRetry={reload} />,
    roast: <RoastHomeCard />,
  };
  // What someone cares about most leads; the usual sections follow in two columns.
  // Safe to spend and the week ahead have fixed places at the top, whatever the order says.
  const split = layout.indexOf('insights');
  const lead = layout.slice(0, split).filter((id) => cards[id]);
  const rest = layout.slice(split + 1).filter((id) => cards[id] && (!isBrandNew || !NEEDS_HISTORY.includes(id)));
  const columns = [rest.filter((id) => WIDE.includes(id)), rest.filter((id) => !WIDE.includes(id))];
  const hasExtras = rest.some((id) => EXTRA.includes(id));
  const toggleMore = () => {
    setMore(!more);
    try {
      localStorage.setItem(MORE_KEY, more ? '0' : '1');
    } catch {
      // Private mode: the choice just doesn't stick.
    }
  };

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
        safeFirst={layout.includes('safe')}
        onRetry={reload}
      />

      {offer && <PersonalizeOffer onLater={dismissOffer} />}
      {user && !user.isDemo && !checklist.dismissed && data.recent.status === 'ok' && data.goals.status === 'ok' && (
        <StartChecklist
          firstName={firstName}
          hasTransactions={!isBrandNew}
          hasGoals={data.goals.data.length > 0}
          onAdd={() => setAddOpen(true)}
          onDismiss={checklist.dismiss}
        />
      )}

      <div data-home-card="upcoming" className="empty:hidden">
        <AgendaCard week={data.week} friends={data.friends} isBrandNew={isBrandNew} onRetry={reload} />
      </div>

      <div className="grid gap-4 empty:hidden md:grid-cols-2 lg:gap-6">
        {lead.map((id, i) => (
          <div key={id} data-home-card={id} className={cn('min-w-0 [&>section]:h-full', i === lead.length - 1 && lead.length % 2 === 1 && 'md:col-span-2')}>
            {cards[id]}
          </div>
        ))}
      </div>

      <div data-home-card="insights" className="empty:hidden">
        <InsightsCarousel />
      </div>

      <FriendsCard friends={data.friends} />

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-5 lg:items-start lg:gap-6">
        {columns.map((column, i) => (
          <div key={i} className={cn('flex flex-col gap-4 empty:hidden lg:gap-6', i === 0 ? 'lg:col-span-3' : columns[0].length ? 'lg:col-span-2' : 'lg:col-span-5')}>
            {column.map((id) => (
              <div key={id} data-home-card={id} className={cn('min-w-0', EXTRA.includes(id) && !more && 'max-lg:hidden')}>
                {cards[id]}
              </div>
            ))}
          </div>
        ))}
      </div>

      {hasExtras && (
        <Button variant="ghost" className="self-center lg:hidden" aria-expanded={more} onClick={toggleMore}>
          {more ? 'Show less' : 'More of your month'}
          <ChevronDown className={cn('transition-transform motion-reduce:transition-none', more && 'rotate-180')} aria-hidden="true" />
        </Button>
      )}

      <AddSheet open={addOpen} onOpenChange={setAddOpen} />
    </div>
  );
}
