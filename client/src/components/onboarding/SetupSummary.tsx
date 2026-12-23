import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Camera, ChevronRight, FileUp, LayoutDashboard, MessageCircle, PenLine, PiggyBank, Repeat, Target, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { futureAge } from '@/lib/age';
import { HOME_CARD_NAMES, listNames, TONE_NAMES } from '@/lib/personalize-copy';
import type { User } from '@/types';
import type { SetupResult } from './answers';

interface Row {
  icon: LucideIcon;
  title: string;
  detail: string;
  to: string;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function rowsFor(user: User, { setup }: SetupResult): Row[] {
  const p = user.preferences;
  const rows: Row[] = [];
  if (setup.rules.length)
    rows.push({ icon: Repeat, title: count(setup.rules.length, 'repeating payment', 'repeating payments'), detail: `${listNames(setup.rules.map((r) => r.name))}. Vireo adds them on the day.`, to: '/activity?tab=recurring' });
  if (setup.goals.length) rows.push({ icon: Target, title: count(setup.goals.length, 'goal', 'goals'), detail: listNames(setup.goals.map((g) => g.name)), to: '/goals' });
  if (setup.budgets.length)
    rows.push({ icon: PiggyBank, title: count(setup.budgets.length, 'budget', 'budgets'), detail: `For ${listNames(setup.budgets.map((b) => b.category))}, starting this month.`, to: '/budgets' });
  if (p?.struggles.length) {
    const pinned = p.homeLayout.slice(0, p.struggles.length).map((c) => HOME_CARD_NAMES[c]);
    rows.push({ icon: LayoutDashboard, title: 'Home, in your order', detail: `${listNames(pinned)} pinned to the top.`, to: '/' });
  }
  if (p?.logging === 'import') rows.push({ icon: FileUp, title: 'Statement import comes first', detail: 'It leads the + menu and your Home shortcuts.', to: '/import' });
  if (p?.logging === 'snap') rows.push({ icon: Camera, title: 'Snap comes first', detail: 'It leads the + menu and your Home shortcuts.', to: '/snap' });
  if (p?.logging === 'manual' || p?.logging === 'mix') rows.push({ icon: PenLine, title: 'Shortcuts on Home', detail: 'Add, snap or import in one tap.', to: '/' });
  if (p) rows.push({ icon: MessageCircle, title: `Future You, ${TONE_NAMES[p.tone].toLowerCase()}`, detail: `Speaking to you from age ${futureAge(user)}.`, to: '/future' });
  return rows;
}

/** The last screen: exactly what was set up, each with a way there. */
export function SetupSummary({ user, result }: { user: User; result: SetupResult }) {
  const rows = rowsFor(user, result);
  const name = user.displayName?.split(/\s+/)[0];
  const first = user.preferences?.logging;
  const start: { to: string; label: ReactNode } | null =
    first === 'import' ? { to: '/import', label: <><FileUp /> Import your first statement</> } : first === 'snap' ? { to: '/snap', label: <><Camera /> Snap your first receipt</> } : null;

  return (
    <div className="flex flex-col gap-6 animate-in fade-in-0 motion-reduce:animate-none" data-testid="setup-summary">
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-3xl leading-tight font-semibold text-text lg:text-4xl">{name ? `${name}, your Vireo is ready` : 'Your Vireo is ready'}</h1>
        <p className="text-base text-text-2">
          {rows.length > 1 ? 'Here’s what we set up. Tap anything to have a look.' : 'You kept it simple, and that works too. Fill in the rest any time in Settings, under Personalize Vireo.'}
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.title}>
            <Link
              to={r.to}
              className="flex min-h-16 items-center gap-3.5 rounded-lg border border-border bg-surface-2 p-3 outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-soft">
                <r.icon className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-semibold text-text">{r.title}</span>
                <span className="text-caption text-text-2">{r.detail}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-text-3" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2 pb-6">
        {start && (
          <Button asChild size="lg" block>
            <Link to={start.to}>{start.label}</Link>
          </Button>
        )}
        <Button asChild size="lg" block variant={start ? 'secondary' : 'primary'}>
          <Link to="/">Go to Home</Link>
        </Button>
      </div>
    </div>
  );
}
