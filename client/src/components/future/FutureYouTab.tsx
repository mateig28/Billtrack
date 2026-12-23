import { lazy, Suspense, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Camera, FileUp, Info, MessageCircle, Sprout } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';
import { CategoryIcon } from '@/lib/categories';
import { CASH_RETURN, comparePaths, round2 } from '@/lib/engine';
import { cn } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import { useChat } from '@/components/future/chat/ChatProvider';
import { futureAge } from '@/lib/age';
import { exact, roughCount, whole } from './format';
import { RangeField } from './RangeField';
import type { FutureOverview } from './types';

const PathsChart = lazy(() => import('./PathsChart'));

/** Used when we don't know the birth year. */
const ASSUMED_AGE = 20;

/** The user's choices on this tab. null = not touched yet, so use the default. */
export interface FutureYouState {
  age: number | null;
  trimmed: string[] | null;
  trimPercent: number;
  returnPercent: number;
}

export const INITIAL_FUTURE_YOU: FutureYouState = { age: null, trimmed: null, trimPercent: 30, returnPercent: 5 };

interface Props {
  overview: FutureOverview;
  state: FutureYouState;
  onChange: (patch: Partial<FutureYouState>) => void;
}

export function FutureYouTab({ overview, state, onChange }: Props) {
  const { user } = useAuth();
  const { openChat, preload } = useChat();
  const { monthlyNet, monthlyExpenses, monthlyIncome, categories } = overview;

  const today = overview.age ?? ASSUMED_AGE;
  const minAge = Math.max(25, today + 1);
  const maxAge = Math.max(40, minAge + 10);
  const defaultAge = futureAge(user);
  const age = Math.min(maxAge, Math.max(minAge, state.age ?? defaultAge));
  const years = age - today;

  const trimmed = state.trimmed ?? categories.slice(0, 2).map((c) => c.name);
  const trim = round2(categories.filter((c) => trimmed.includes(c.name)).reduce((sum, c) => sum + c.monthly, 0) * (state.trimPercent / 100));

  const paths = comparePaths({
    startBalance: overview.startBalance,
    monthlyNet,
    trim,
    years,
    annualReturn: state.returnPercent / 100,
  });
  const current = paths.current[paths.current.length - 1].total;
  const upgraded = paths.upgraded[paths.upgraded.length - 1].total;
  const difference = round2(upgraded - current);
  const rows = paths.current.map((p, i) => ({ age: today + p.year, current: p.total, upgraded: paths.upgraded[i].total }));

  // Count up when the numbers first appear; once someone plays with the controls, follow them instantly.
  const untouched = state.age === null && state.trimmed === null && state.trimPercent === 30 && state.returnPercent === 5;
  const noData = monthlyIncome === 0 && monthlyExpenses === 0;

  const toggle = (name: string) => onChange({ trimmed: trimmed.includes(name) ? trimmed.filter((n) => n !== name) : [...trimmed, name] });

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <section aria-labelledby="meet-heading" className="flex flex-col gap-3">
        <h2 id="meet-heading" className="font-display-tight text-3xl leading-tight text-text lg:text-4xl">
          Meet you at {age}.
        </h2>
        <Button className="self-start" onPointerEnter={preload} onFocus={preload} onClick={() => openChat({ age })}>
          <MessageCircle aria-hidden="true" /> Talk to Future You
        </Button>
        <div className="max-w-md">
          <RangeField label="Age" display={`${age}`} value={age} min={minAge} max={maxAge} step={1} onChange={(v) => onChange({ age: v })} />
        </div>
        {overview.age === null && (
          <Note>
            We assumed you’re {ASSUMED_AGE}.{' '}
            <Link to="/settings" className="font-semibold text-brand-soft underline underline-offset-4">
              Add your birth year in Settings
            </Link>{' '}
            to make this yours.
          </Note>
        )}
        {overview.estimate && !noData && <Note>Rough guess: there’s less than a full month of history so far. It gets sharper as you log more.</Note>}
      </section>

      {noData ? (
        <EmptyState
          icon={Sprout}
          title="Future you is still a mystery"
          description="Add some money in and out, and we’ll introduce you. A statement or a receipt is enough to start."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild>
                <Link to="/import">
                  <FileUp /> Import a statement
                </Link>
              </Button>
              <Button asChild variant="secondary">
                <Link to="/snap">
                  <Camera /> Snap a receipt
                </Link>
              </Button>
            </div>
          }
        />
      ) : (
        <>
          {monthlyNet <= 0 && (
            <p className="rounded-md border border-caution/40 bg-caution/10 px-4 py-3 text-sm text-text">
              {monthlyNet < 0
                ? 'Right now you’re spending a bit more than comes in. Here’s what a small change does…'
                : 'Right now everything that comes in goes out. Here’s what a small change does…'}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:gap-4">
            <PathCard title="Current you" age={age} amount={current} countUp={untouched}>
              {monthlyNet > 0
                ? `Keeps saving ${exact(monthlyNet)} a month in a plain account (${CASH_RETURN * 100}% a year).`
                : monthlyNet < 0
                  ? `Keeps spending ${exact(-monthlyNet)} a month more than comes in.`
                  : 'Keeps nothing aside at the end of the month.'}
            </PathCard>
            <PathCard title="Upgraded you" age={age} amount={upgraded} countUp={untouched} highlighted>
              {upgradedStory(monthlyNet, trim, state.returnPercent)}
            </PathCard>
          </div>

          <Difference difference={difference} overview={overview} hasTrim={trim > 0} />

          <Card className="gap-5 lg:grid lg:grid-cols-2 lg:items-stretch lg:gap-8 lg:p-6">
            <div className="flex min-w-0 flex-col gap-4">
              <CardTitle>Upgrade yourself</CardTitle>
              {categories.length > 0 ? (
                <>
                  <div className="flex flex-col gap-2">
                    <p className="text-sm text-text-2">Trim a bit from:</p>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Categories to trim">
                      {categories.map((c) => (
                        <Chip
                          key={c.name}
                          selected={trimmed.includes(c.name)}
                          onClick={() => toggle(c.name)}
                          icon={<CategoryIcon icon={c.icon} size={16} />}
                          className="h-auto min-h-11 py-1.5 text-left whitespace-normal"
                        >
                          {c.name} <span className="tabular">{whole(c.monthly)}/mo</span>
                        </Chip>
                      ))}
                    </div>
                  </div>
                  <RangeField
                    label="Trim by"
                    display={`${state.trimPercent}%`}
                    value={state.trimPercent}
                    min={5}
                    max={100}
                    step={5}
                    onChange={(v) => onChange({ trimPercent: v })}
                    hint={trim > 0 ? `Frees up ${exact(trim)} a month.` : 'Pick a category above to free some money.'}
                  />
                </>
              ) : (
                <p className="text-sm text-text-2">No treat spending to trim yet. Try your own numbers in What-if.</p>
              )}
              <RangeField
                label="Yearly return"
                display={`${state.returnPercent}%`}
                value={state.returnPercent}
                min={0}
                max={8}
                step={0.5}
                onChange={(v) => onChange({ returnPercent: v })}
                hint="Assumed, not guaranteed. Real returns go up and down."
              />
            </div>
            <Suspense fallback={<Skeleton className="h-64 w-full lg:h-80" />}>
              <PathsChart data={rows} />
            </Suspense>
          </Card>
        </>
      )}
    </div>
  );
}

function upgradedStory(monthlyNet: number, trim: number, returnPercent: number): string {
  if (trim <= 0) return 'Nothing trimmed yet, so it’s the same story for now.';
  if (monthlyNet >= 0) return `Same life, but trims ${exact(trim)} a month and invests it at an assumed ${returnPercent}%.`;
  const left = round2(monthlyNet + trim);
  if (left > 0) return `Trims ${exact(trim)} a month: closes the gap and invests the other ${exact(left)} at an assumed ${returnPercent}%.`;
  if (left === 0) return `Trims ${exact(trim)} a month, which closes the gap exactly.`;
  return `Trims ${exact(trim)} a month, which shrinks the gap to ${exact(-left)}.`;
}

function Note({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-caption text-text-2">
      <Info className="mt-0.5 size-4 shrink-0 text-text-3" strokeWidth={1.75} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

interface PathCardProps {
  title: string;
  age: number;
  amount: number;
  countUp: boolean;
  highlighted?: boolean;
  children: ReactNode;
}

function PathCard({ title, age, amount, countUp, highlighted, children }: PathCardProps) {
  return (
    <Card className={cn('gap-2', highlighted && 'border-brand-soft/50 bg-brand-tint')} aria-label={title} role="group">
      <p className={cn('label-caps', highlighted && 'text-brand-soft')}>
        {title} at {age}
      </p>
      <Money amount={amount} decimals={0} display countUp={countUp} className={cn('text-3xl lg:text-4xl', highlighted ? 'text-brand-soft' : 'text-text')} />
      <p className="text-sm text-text-2">{children}</p>
    </Card>
  );
}

function Difference({ difference, overview, hasTrim }: { difference: number; overview: FutureOverview; hasTrim: boolean }) {
  if (difference < 1) {
    return (
      <p className="rounded-lg border border-dashed border-border-strong px-5 py-4 text-sm text-text-2" aria-live="polite">
        {hasTrim ? 'This trim doesn’t close the gap yet. Try trimming a bit more.' : 'Trim something below and watch the gap open up.'}
      </p>
    );
  }

  const months = overview.monthlyExpenses > 0 ? difference / overview.monthlyExpenses : 0;
  const spending =
    months >= 1.5 ? `about ${roughCount(Math.round(months))} months of your current spending` : months >= 0.75 ? 'about a month of your current spending' : null;

  const equivalents: string[] = [];
  const deliveries = overview.averageDelivery ? difference / overview.averageDelivery : 0;
  if (deliveries >= 2) equivalents.push(`≈ ${roughCount(deliveries)} food deliveries`);
  for (const goal of overview.goals) {
    if (equivalents.length >= 3) break;
    const times = goal.targetAmount > 0 ? difference / goal.targetAmount : 0;
    if (times >= 1) equivalents.push(`≈ ${roughCount(times)} × your “${goal.name}” goal`);
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5" aria-label="The difference">
      <p className="text-lg leading-snug text-text" aria-live="polite">
        That’s <Money amount={difference} decimals={0} className="font-semibold text-positive" /> more{spending ? `: ${spending}.` : '.'}
      </p>
      {equivalents.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {equivalents.map((text) => (
            <li key={text} className="tabular rounded-full bg-surface-2 px-3 py-1.5 text-caption text-text-2">
              {text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
