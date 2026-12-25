import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlarmClock,
  BellRing,
  CalendarClock,
  ChartPie,
  CheckCheck,
  FileText,
  Gift,
  Hand,
  HandCoins,
  Handshake,
  Inbox,
  Medal,
  PiggyBank,
  Receipt,
  Settings,
  Sparkles,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import api, { apiErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { setUnread, useUnread } from './store';

interface Item {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

const ICONS: Record<string, LucideIcon> = {
  friend_request: UserPlus,
  friend_accepted: UserCheck,
  group: Users,
  split_added: Receipt,
  split_disputed: Hand,
  split_updated: Receipt,
  settle_confirm: HandCoins,
  settle_confirmed: Handshake,
  debt_created: HandCoins,
  debt_due: CalendarClock,
  debt_overdue: AlarmClock,
  nudge: BellRing,
  payday: Wallet,
  autosave: PiggyBank,
  bill_due: CalendarClock,
  budget: ChartPie,
  wishlist: Gift,
  challenge: Trophy,
  badge: Medal,
  weekly_recap: Sparkles,
  monthly_report: FileText,
};

const URGENT = new Set(['debt_overdue', 'split_disputed']);

function grouped(items: Item[]): [string, Item[]][] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const week = new Date(today);
  week.setDate(week.getDate() - 6);
  const groups: [string, Item[]][] = [
    ['Today', []],
    ['This week', []],
    ['Earlier', []],
  ];
  for (const item of items) {
    const at = new Date(item.createdAt);
    groups[at >= today ? 0 : at >= week ? 1 : 2][1].push(item);
  }
  return groups.filter(([, list]) => list.length);
}

function when(iso: string, group: string): string {
  if (group === 'Today') return formatDate(iso, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  if (group === 'This week') return formatDate(iso, { weekday: 'short' });
  return formatDate(iso, { day: 'numeric', month: 'short' });
}

export function InboxPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [marking, setMarking] = useState(false);
  const unread = useUnread();
  const navigate = useNavigate();

  const load = useCallback(async () => {
    try {
      const { data } = await api.get<{ items: Item[]; unread: number }>('/notifications');
      setItems(data.items);
      setUnread(data.unread);
      setError(null);
    } catch (err) {
      setError(apiErrorMessage(err, 'Your inbox didn’t load.'));
    }
  }, []);

  // Loads on arrival, and again when the bell hears about something new.
  useEffect(() => {
    void load();
  }, [load, unread]);

  const markRead = async (item: Item) => {
    if (item.readAt) return;
    setItems((list) => list?.map((i) => (i.id === item.id ? { ...i, readAt: new Date().toISOString() } : i)) ?? list);
    try {
      const { data } = await api.post<{ unread: number }>(`/notifications/${item.id}/read`);
      setUnread(data.unread);
    } catch {
      // It stays unread on the server and shows up again next time.
    }
  };

  const open = (item: Item) => {
    void markRead(item);
    if (item.link && item.link !== '/notifications') navigate(item.link);
  };

  const markAll = async () => {
    setMarking(true);
    try {
      await api.post('/notifications/read-all');
      setItems((list) => list?.map((i) => ({ ...i, readAt: i.readAt ?? new Date().toISOString() })) ?? list);
      setUnread(0);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setMarking(false);
    }
  };

  const anyUnread = items?.some((i) => !i.readAt);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Notifications"
        description="The things worth a tap on the shoulder."
        actions={
          <>
            {anyUnread && (
              <Button variant="secondary" size="sm" loading={marking} onClick={markAll}>
                <CheckCheck /> Mark all read
              </Button>
            )}
            <Button variant="ghost" size="icon-sm" asChild>
              <Link to="/settings" aria-label="Notification settings">
                <Settings />
              </Link>
            </Button>
          </>
        }
      />

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4 text-sm text-text-2">
          <span>{error}</span>
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      )}

      {!items ? (
        !error && (
          <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-20 w-full rounded-lg" />
            ))}
          </div>
        )
      ) : items.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="All quiet"
          description="Splits, due dates, budgets and your weekly recap land here. Want a buzz on your phone too? Turn on push."
          action={
            <Button asChild variant="secondary">
              <Link to="/settings">Notification settings</Link>
            </Button>
          }
        />
      ) : (
        grouped(items).map(([label, list]) => (
          <section key={label} aria-label={label} className="flex flex-col gap-2">
            <h2 className="label-caps px-1">{label}</h2>
            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
              {list.map((item) => {
                const Icon = ICONS[item.type] ?? BellRing;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => open(item)}
                      className={cn(
                        'flex w-full items-start gap-3 px-4 py-3.5 text-left outline-none transition-colors duration-(--dur-fast) ease-vireo hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                        !item.readAt && 'bg-brand-tint',
                      )}
                    >
                      <span className={cn('grid size-10 shrink-0 place-items-center rounded-full bg-surface-3', URGENT.has(item.type) ? 'text-negative' : 'text-brand-soft')}>
                        <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className={cn('text-sm break-words text-text', !item.readAt && 'font-semibold')}>{item.title}</span>
                        <span className="text-caption break-words text-text-2">{item.body}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-2">
                        <time dateTime={item.createdAt} className="text-xs tabular text-text-3">
                          {when(item.createdAt, label)}
                        </time>
                        {!item.readAt && (
                          <span className="size-2 rounded-full bg-brand-soft">
                            <span className="sr-only">Unread</span>
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
