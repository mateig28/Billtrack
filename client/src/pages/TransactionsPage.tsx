import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle, CalendarClock, CalendarDays, Camera, ChevronLeft, ChevronRight, CreditCard, FileUp, History, Plus, Search,
  SearchX, SlidersHorizontal, X,
} from 'lucide-react';
import api, { apiErrorMessage } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { PaginatedTransactions, Transaction } from '@/types';
import { formatDate, formatMonth } from '@/lib/format';
import { cn } from '@/lib/utils';
import { isMoneyIn } from '@/lib/money-direction';
import { PageHeader } from '@/components/ui/page-header';
import { CalendarTab } from '@/components/calendar/CalendarTab';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Sheet } from '@/components/ui/sheet';
import { TransactionDetailContent } from '@/components/TransactionDetail';
import { TransactionForm } from '@/components/TransactionForm';
import { TransactionRow } from '@/components/activity/TransactionRow';
import { LoadMore } from '@/components/activity/LoadMore';
import { useHistory } from '@/components/activity/useHistory';
import { CategoryFilterSheet, type FilterCategory } from '@/components/activity/CategoryFilterSheet';
import { RecurringTab } from '@/components/recurring/RecurringTab';
import { SubscriptionsTab } from '@/components/recurring/SubscriptionsTab';
import {
  SOURCE_LABELS, dayKey, paymentLabel, signedAmount, toDateInput, transactionTitle, type ActivityTransaction,
} from '@/components/activity/shared';

type TypeFilter = 'all' | 'income' | 'expense';
type PayFilter = 'all' | 'card' | 'cash';
type SheetState =
  | { mode: 'closed' }
  | { mode: 'add' }
  | { mode: 'detail' | 'edit' | 'delete'; txn: ActivityTransaction };

const MONTHS_BACK = 36;

function currentYm() {
  const d = new Date();
  return { y: d.getFullYear(), m: d.getMonth() + 1 };
}

function parseYm(raw: string | null) {
  const match = raw?.match(/^(\d{4})-(\d{2})$/);
  if (!match) return currentYm();
  const y = Number(match[1]);
  const m = Number(match[2]);
  if (m < 1 || m > 12) return currentYm();
  return { y, m };
}

function ymIndex({ y, m }: { y: number; m: number }) {
  return y * 12 + (m - 1);
}

function dayHeading(key: string, withYear = false) {
  const today = toDateInput();
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (key === today) return 'Today';
  if (key === toDateInput(y)) return 'Yesterday';
  const [yy, mm, dd] = key.split('-').map(Number);
  return formatDate(new Date(yy, mm - 1, dd), { weekday: 'short', day: 'numeric', month: 'short', ...(withYear && yy !== y.getFullYear() && { year: 'numeric' }) });
}

/** Same rule as the server's search: every word has to appear somewhere. */
function matchesSearch(t: ActivityTransaction, q: string) {
  if (!q) return true;
  const hay = [t.merchant, t.note, t.category.name, t.subcategory?.name].filter(Boolean).join(' ').toLowerCase();
  return q.split(/\s+/).every((word) => hay.includes(word));
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading transactions">
      {[0, 1].map((g) => (
        <div key={g} className="flex flex-col gap-3">
          <Skeleton className="h-4 w-28" />
          {[0, 1, 2].map((r) => (
            <div key={r} className="flex items-center gap-3 px-2">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-3 w-1/4" />
              </div>
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function TransactionsPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const ym = parseYm(params.get('month'));
  const now = currentYm();
  const isCurrentMonth = ymIndex(ym) === ymIndex(now);
  const canGoNext = ymIndex(ym) < ymIndex(now);
  const canGoPrev = ymIndex(now) - ymIndex(ym) < MONTHS_BACK;
  const tab = params.get('tab') ?? 'transactions';

  const setParam = (key: string, value: string | null) => {
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (value === null) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true },
    );
  };

  const shiftMonth = (delta: number) => {
    const d = new Date(ym.y, ym.m - 1 + delta, 1);
    const target = { y: d.getFullYear(), m: d.getMonth() + 1 };
    setParam('month', ymIndex(target) === ymIndex(now) ? null : `${target.y}-${String(target.m).padStart(2, '0')}`);
  };

  // Data
  const [monthTxns, setMonthTxns] = useState<ActivityTransaction[]>([]);
  const [planned, setPlanned] = useState<ActivityTransaction[]>([]);
  const [monthStatus, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [monthError, setError] = useState('');
  const requestId = useRef(0);

  const loadMonth = useCallback(
    async (quiet = false) => {
      const id = ++requestId.current;
      if (!quiet) setStatus('loading');
      try {
        const [monthRes, plannedRes] = await Promise.all([
          api.get<PaginatedTransactions>('/finance/transactions', { params: { month: ym.m, year: ym.y, limit: 1000 } }),
          api.get<PaginatedTransactions>('/finance/transactions', { params: { pending: true, limit: 100 } }),
        ]);
        if (id !== requestId.current) return;
        setMonthTxns(monthRes.data.data as ActivityTransaction[]);
        setPlanned(
          (plannedRes.data.data as ActivityTransaction[]).slice().sort((a, b) => a.date.localeCompare(b.date)),
        );
        setStatus('ready');
      } catch (err) {
        if (id !== requestId.current) return;
        setError(apiErrorMessage(err, 'Couldn’t load your activity.'));
        setStatus('error');
      }
    },
    [ym.m, ym.y],
  );

  useEffect(() => {
    loadMonth();
  }, [loadMonth]);

  // Filters
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [payFilter, setPayFilter] = useState<PayFilter>('all');
  // Category filter lives in the URL (?category=id1,id2) so Home's donut can deep-link into it.
  const categoryParam = params.get('category') ?? '';
  const catFilter = useMemo(() => categoryParam.split(',').filter(Boolean), [categoryParam]);
  const setCatFilter = (ids: string[]) => setParam('category', ids.length ? ids.join(',') : null);
  const [sourceFilter, setSourceFilter] = useState<string[]>([]);
  const [catSheetOpen, setCatSheetOpen] = useState(false);

  const q = query.trim().toLowerCase();
  const filtersActive = !!q || typeFilter !== 'all' || payFilter !== 'all' || catFilter.length > 0 || sourceFilter.length > 0;
  const clearFilters = () => {
    setQuery('');
    setTypeFilter('all');
    setPayFilter('all');
    setCatFilter([]);
    setSourceFilter([]);
  };

  // Searching always looks through everything; "All history" browses it.
  const browsing = params.get('view') === 'all';
  const all = browsing || q.length > 0;
  const history = useHistory(all && tab === 'transactions', { q, type: typeFilter, method: payFilter, categories: catFilter, sources: sourceFilter });
  const txns = all ? history.items : monthTxns;
  const status = all ? history.status : monthStatus;
  const error = all ? history.error : monthError;
  const load = async (quiet = false) => {
    await Promise.all([loadMonth(quiet), all ? history.reload(quiet) : null]);
  };

  const applyFilters = useCallback(
    (list: ActivityTransaction[]) =>
      list.filter(
        (t) =>
          matchesSearch(t, q) &&
          (typeFilter === 'all' || t.type === typeFilter) &&
          (payFilter === 'all' || t.paymentMethod === payFilter) &&
          (catFilter.length === 0 || catFilter.includes(t.categoryId)) &&
          (sourceFilter.length === 0 || sourceFilter.includes(t.source ?? 'manual')),
      ),
    [q, typeFilter, payFilter, catFilter, sourceFilter],
  );

  const totals = useMemo(() => {
    if (all) return { ...history.totals, net: history.totals.income - history.totals.out };
    let income = 0;
    let out = 0;
    for (const t of txns) {
      if (t.type === 'income') income += t.amount;
      else if (t.type === 'expense') out += t.amount;
    }
    return { income, out, net: income - out };
  }, [txns, all, history.totals]);

  const usedCategories = useMemo<FilterCategory[]>(() => {
    if (all) return history.categories;
    const map = new Map<string, FilterCategory>();
    for (const t of txns) {
      const c = map.get(t.categoryId);
      if (c) c.count += 1;
      else map.set(t.categoryId, { id: t.categoryId, name: t.category.name, icon: t.category.icon, color: t.category.color, count: 1 });
    }
    return [...map.values()].sort((a, b) => b.count - a.count);
  }, [txns, all, history.categories]);

  const sources = useMemo(() => (all ? history.sources : [...new Set(txns.map((t) => t.source ?? 'manual'))]), [txns, all, history.sources]);

  // In history the server has already filtered.
  const filtered = useMemo(() => (all ? txns : applyFilters(txns)), [applyFilters, txns, all]);
  const filteredPlanned = useMemo(() => (isCurrentMonth || all ? applyFilters(planned) : []), [applyFilters, planned, isCurrentMonth, all]);

  const groups = useMemo(() => {
    const sorted = filtered.slice().sort((a, b) => b.date.localeCompare(a.date));
    const out: { key: string; items: ActivityTransaction[]; net: number }[] = [];
    for (const t of sorted) {
      const key = dayKey(t.date);
      let g = out[out.length - 1];
      if (!g || g.key !== key) {
        g = { key, items: [], net: 0 };
        out.push(g);
      }
      g.items.push(t);
      g.net += signedAmount(t);
    }
    return out;
  }, [filtered]);

  // Sheets & actions
  const [sheet, setSheet] = useState<SheetState>({ mode: 'closed' });
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const closeSheet = () => setSheet({ mode: 'closed' });

  // Following a link to another tab (e.g. "Change it in Recurring") closes any open sheet.
  useEffect(() => {
    setSheet({ mode: 'closed' });
  }, [tab]);

  const complete = async (t: ActivityTransaction) => {
    setCompletingId(t.id);
    try {
      await api.post(`/finance/transactions/${t.id}/complete`);
      showToast('Done. It counts toward your balance now.');
      if (sheet.mode !== 'closed') closeSheet();
      await load(true);
    } catch (err) {
      showToast(apiErrorMessage(err, 'Couldn’t mark it as done.'), 'error');
    } finally {
      setCompletingId(null);
    }
  };

  const confirmDelete = async () => {
    if (sheet.mode !== 'delete') return;
    setDeleting(true);
    try {
      await api.delete(`/finance/transactions/${sheet.txn.id}`);
      showToast('Deleted. Poof.');
      closeSheet();
      await load(true);
    } catch (err) {
      showToast(apiErrorMessage(err, 'Couldn’t delete it. Try again.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const afterSave = () => {
    closeSheet();
    load(true);
  };

  const rowHandlers = (t: ActivityTransaction) => ({
    onOpen: () => setSheet({ mode: 'detail', txn: t }),
    onEdit: () => setSheet({ mode: 'edit', txn: t }),
    onDelete: () => setSheet({ mode: 'delete', txn: t }),
    onComplete: t.isPending ? () => complete(t) : undefined,
    completing: completingId === t.id,
  });

  const sheetTitle =
    sheet.mode === 'add' ? 'Add a transaction' : sheet.mode === 'edit' ? 'Edit transaction' : sheet.mode === 'delete' ? 'Delete this one?' : 'Transaction';

  const monthLabel = formatMonth(ym.m, ym.y);
  const typeOptions: { value: TypeFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'income', label: 'Money in' },
    { value: 'expense', label: 'Money out' },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Activity"
        description="Every money move, sorted and searchable."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => navigate('/import#history')} aria-label="Imports: see and undo past imports">
              <History aria-hidden="true" /> Imports
            </Button>
            <Button className="hidden lg:inline-flex" onClick={() => setSheet({ mode: 'add' })}>
              <Plus aria-hidden="true" /> Add
            </Button>
          </div>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setParam('tab', v === 'transactions' ? null : v)}>
        <TabsList>
          <TabsTrigger value="transactions">Transactions</TabsTrigger>
          <TabsTrigger value="calendar">Calendar</TabsTrigger>
          <TabsTrigger value="recurring">Recurring</TabsTrigger>
          <TabsTrigger value="subscriptions">Subscriptions</TabsTrigger>
        </TabsList>

        <TabsContent value="transactions" className="flex flex-col gap-4">
          {/* Month switcher + totals */}
          <section aria-label="Month" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 sm:p-4">
            {all ? (
              <div className="flex min-h-11 items-center justify-between gap-3 px-1">
                <div className="flex min-w-0 flex-col">
                  <h2 className="font-display-tight text-xl text-text">{q ? 'Search results' : 'All history'}</h2>
                  <p className="text-caption text-text-3" aria-live="polite" data-testid="history-count">
                    {status === 'ready' ? `${history.total.toLocaleString('en')} ${history.total === 1 ? 'transaction' : 'transactions'}${filtersActive ? ' found' : ''}` : 'Looking…'}
                  </p>
                </div>
                <Button variant="secondary" size="sm" className="h-11" onClick={() => { setQuery(''); setParam('view', null); }}>
                  <CalendarDays aria-hidden="true" /> By month
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => shiftMonth(-1)} disabled={!canGoPrev}>
                  <ChevronLeft />
                </Button>
                <div className="flex flex-col items-center">
                  <h2 className="font-display-tight text-xl text-text" aria-live="polite">
                    {monthLabel}
                  </h2>
                  <span className="flex gap-4 text-caption text-brand-soft">
                    {!isCurrentMonth && (
                      <button type="button" onClick={() => setParam('month', null)} className="relative underline-offset-4 after:absolute after:-inset-3 after:content-[''] hover:underline">
                        This month
                      </button>
                    )}
                    <button type="button" onClick={() => setParam('view', 'all')} className="relative underline-offset-4 after:absolute after:-inset-3 after:content-[''] hover:underline">
                      All history
                    </button>
                  </span>
                </div>
                <Button variant="ghost" size="icon" aria-label="Next month" onClick={() => shiftMonth(1)} disabled={!canGoNext}>
                  <ChevronRight />
                </Button>
              </div>
            )}
            <dl className="grid grid-cols-3 divide-x divide-border border-t border-border pt-3 text-center">
              {[
                { label: 'In', node: <Money amount={totals.income} kind="income" /> },
                { label: 'Out', node: <Money amount={totals.out} kind="expense" /> },
                { label: 'Net', node: <Money amount={totals.net} kind={totals.net >= 0 ? 'income' : 'expense'} /> },
              ].map((s) => (
                <div key={s.label} className="flex min-w-0 flex-col gap-0.5 px-1">
                  <dt className="label-caps text-text-3">{s.label}</dt>
                  <dd className="truncate text-sm font-semibold sm:text-base">
                    {status === 'loading' ? <Skeleton className="mx-auto h-5 w-16" /> : s.node}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Search + filters */}
          <div className="flex flex-col gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-text-3" strokeWidth={1.75} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search your whole history"
                aria-label="Search transactions"
                className="h-11 w-full rounded-md border border-border bg-surface-2 pr-11 pl-10 text-base text-text outline-none transition-colors placeholder:text-text-3 hover:border-border-strong focus-visible:border-brand-soft focus-visible:bg-surface focus:shadow-none [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-sm text-text-3 hover:text-text focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <X className="size-4" strokeWidth={1.75} />
                </button>
              )}
            </div>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="Filters">
              {typeOptions.map((o) => (
                <Chip key={o.value} selected={typeFilter === o.value} onClick={() => setTypeFilter(o.value)}>
                  {o.label}
                </Chip>
              ))}
              <span className="w-px shrink-0 self-stretch bg-border" aria-hidden="true" />
              <Chip
                selected={catFilter.length > 0}
                className={cn(catFilter.length > 0 && 'order-first')}
                onClick={() => setCatSheetOpen(true)}
                icon={<SlidersHorizontal strokeWidth={1.75} aria-hidden="true" />}
                aria-haspopup="dialog"
              >
                {catFilter.length === 1
                  ? (usedCategories.find((c) => c.id === catFilter[0])?.name ?? 'Categories · 1')
                  : catFilter.length > 1
                    ? `Categories · ${catFilter.length}`
                    : 'Categories'}
              </Chip>
              {(['card', 'cash'] as const).map((p) => (
                <Chip key={p} selected={payFilter === p} onClick={() => setPayFilter(payFilter === p ? 'all' : p)}>
                  {paymentLabel(p)}
                </Chip>
              ))}
              {sources.length > 1 &&
                sources.map((s) => (
                  <Chip
                    key={s}
                    selected={sourceFilter.includes(s)}
                    onClick={() => setSourceFilter((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]))}
                  >
                    {SOURCE_LABELS[s] ?? s}
                  </Chip>
                ))}
              {filtersActive && (
                <Chip onClick={clearFilters} icon={<X strokeWidth={1.75} aria-hidden="true" />}>
                  Clear
                </Chip>
              )}
            </div>
          </div>

          {/* List */}
          {status === 'loading' ? (
            <ListSkeleton />
          ) : status === 'error' ? (
            <EmptyState
              icon={AlertTriangle}
              title="That didn’t load"
              description={error}
              action={<Button variant="secondary" onClick={() => load()}>Try again</Button>}
            />
          ) : txns.length === 0 && filteredPlanned.length === 0 && !(all && filtersActive) ? (
            <EmptyState
              icon={CreditCard}
              title={isCurrentMonth || all ? 'Nothing here yet' : `Quiet ${formatMonth(ym.m, ym.y, 'short').split(' ')[0]}`}
              description={
                isCurrentMonth || all
                  ? 'Snap a receipt or import a statement — we’ll do the typing.'
                  : 'No money moves this month. Either very disciplined or very asleep.'
              }
              action={
                isCurrentMonth ? (
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button onClick={() => setSheet({ mode: 'add' })}>
                      <Plus aria-hidden="true" /> Add one
                    </Button>
                    <Button variant="secondary" onClick={() => navigate('/snap')}>
                      <Camera aria-hidden="true" /> Snap
                    </Button>
                    <Button variant="secondary" onClick={() => navigate('/import')}>
                      <FileUp aria-hidden="true" /> Import
                    </Button>
                  </div>
                ) : undefined
              }
            />
          ) : filtered.length === 0 && filteredPlanned.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title="No matches"
              description={all ? 'Nothing in your whole history fits that. Try fewer words.' : 'Nothing fits those filters. Loosen them up a little.'}
              action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
            />
          ) : (
            <div className="flex flex-col gap-4">
              {filteredPlanned.length > 0 && (
                <section aria-labelledby="planned-heading" className="flex flex-col gap-1 rounded-lg border border-caution/30 bg-caution/5 p-2">
                  <h3 id="planned-heading" className="flex items-center gap-2 px-2 pt-1 pb-1.5 text-sm font-semibold text-text">
                    <CalendarClock className="size-4 text-caution" strokeWidth={1.75} aria-hidden="true" />
                    Planned
                    <span className="text-caption font-normal text-text-3">· not in your balance yet</span>
                  </h3>
                  <ul className="flex flex-col">
                    {filteredPlanned.map((t) => (
                      <TransactionRow key={t.id} transaction={t} {...rowHandlers(t)} />
                    ))}
                  </ul>
                </section>
              )}

              {groups.map((g) => (
                <section key={g.key} aria-label={dayHeading(g.key, true)}>
                  <div className="sticky top-(--topbar-h) z-10 -mx-1 flex items-center justify-between bg-bg/90 px-3 py-2 backdrop-blur-md lg:top-0">
                    <h3 className="label-caps text-text-3">{dayHeading(g.key, true)}</h3>
                    <span className="text-caption font-medium">
                      <Money
                        amount={g.net}
                        kind={g.net > 0 ? 'income' : g.net < 0 ? 'expense' : 'neutral'}
                        className={cn(g.net <= 0 && 'text-text-2')}
                      />
                    </span>
                  </div>
                  <ul className="flex flex-col">
                    {g.items.map((t) => (
                      <TransactionRow key={t.id} transaction={t} {...rowHandlers(t)} />
                    ))}
                  </ul>
                </section>
              ))}

              {all && <LoadMore key={txns.length} history={history} />}
              {filtersActive && !all && (
                <p className="text-center text-caption text-text-3">
                  Showing {filtered.length} of {txns.length} this month.
                </p>
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent value="calendar">
          <CalendarTab />
        </TabsContent>

        <TabsContent value="recurring">
          <RecurringTab />
        </TabsContent>
        <TabsContent value="subscriptions">
          <SubscriptionsTab />
        </TabsContent>
      </Tabs>

      <CategoryFilterSheet
        open={catSheetOpen}
        onOpenChange={setCatSheetOpen}
        categories={usedCategories}
        selected={catFilter}
        onChange={setCatFilter}
      />

      <Sheet
        open={sheet.mode !== 'closed'}
        onOpenChange={(o) => !o && closeSheet()}
        title={sheetTitle}
        hideTitle={sheet.mode === 'detail'}
        description={
          sheet.mode === 'delete'
            ? `${transactionTitle(sheet.txn)} will be gone for good. No undo.`
            : undefined
        }
        footer={
          sheet.mode === 'delete' ? (
            <>
              <Button variant="secondary" className="flex-1 shrink" onClick={closeSheet} disabled={deleting}>
                Keep it
              </Button>
              <Button variant="danger" className="flex-1 shrink" onClick={confirmDelete} loading={deleting}>
                Delete
              </Button>
            </>
          ) : undefined
        }
      >
        {sheet.mode === 'add' && <TransactionForm onSuccess={afterSave} />}
        {sheet.mode === 'edit' && (
          <TransactionForm key={sheet.txn.id} editTransaction={sheet.txn as Transaction} onSuccess={afterSave} onCancelEdit={closeSheet} />
        )}
        {sheet.mode === 'detail' && (
          <TransactionDetailContent
            transaction={sheet.txn}
            onEdit={() => setSheet({ mode: 'edit', txn: sheet.txn })}
            onDelete={() => setSheet({ mode: 'delete', txn: sheet.txn })}
            onComplete={sheet.txn.isPending ? () => complete(sheet.txn) : undefined}
            completing={completingId === sheet.txn.id}
            onRecurringCreated={() => load(true)}
          />
        )}
        {sheet.mode === 'delete' && (
          <div className="flex items-center justify-between rounded-md border border-border bg-surface-2 px-4 py-3">
            <span className="truncate text-sm text-text-2">{formatDate(sheet.txn.date)}</span>
            <Money amount={sheet.txn.amount} kind={isMoneyIn(sheet.txn.type) ? 'income' : 'expense'} className="font-semibold" />
          </div>
        )}
      </Sheet>
    </div>
  );
}
