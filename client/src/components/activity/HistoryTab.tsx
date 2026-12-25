import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CalendarClock, Camera, CreditCard, FileUp, Plus, SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/context/ToastContext';
import api, { apiErrorMessage } from '@/lib/api';
import { dataChanged, useDataChanged } from '@/lib/events';
import { formatMonth } from '@/lib/format';
import { shiftMonth } from '@/lib/months';
import { cn } from '@/lib/utils';
import type { PaginatedTransactions } from '@/types';
import { CategoryFilterSheet, type FilterCategory } from './CategoryFilterSheet';
import { HistoryFilters, NO_FILTERS, type Filters } from './HistoryFilters';
import { HistorySummary } from './HistorySummary';
import { LoadMore } from './LoadMore';
import { currentYm, dayHeading, MONTHS_BACK, parseYm, ymIndex, type YearMonth } from './months';
import { dayKey, signedAmount, type ActivityTransaction } from './shared';
import { TransactionRow } from './TransactionRow';
import { TransactionSheets, type SheetState } from './TransactionSheets';
import { useHistory } from './useHistory';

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

/** One month and everything still planned. */
function useMonth({ y, m }: YearMonth) {
  const [state, setState] = useState<{ txns: ActivityTransaction[]; planned: ActivityTransaction[]; status: 'loading' | 'ready' | 'error'; error: string }>({
    txns: [],
    planned: [],
    status: 'loading',
    error: '',
  });
  /** Flipping through months quickly: only the last one asked for may show. */
  const latest = useRef(0);

  const reload = useCallback(
    async (quiet = false) => {
      const id = ++latest.current;
      if (!quiet) setState((s) => ({ ...s, status: 'loading' }));
      try {
        const [month, planned] = await Promise.all([
          api.get<PaginatedTransactions>('/finance/transactions', { params: { month: m, year: y, limit: 1000 } }),
          api.get<PaginatedTransactions>('/finance/transactions', { params: { pending: true, limit: 100 } }),
        ]);
        if (id !== latest.current) return;
        setState({
          txns: month.data.data as ActivityTransaction[],
          planned: (planned.data.data as ActivityTransaction[]).slice().sort((a, b) => a.date.localeCompare(b.date)),
          status: 'ready',
          error: '',
        });
      } catch (err) {
        // A failed quiet refresh keeps the list that is on screen.
        if (id === latest.current) setState((s) => (quiet && s.status === 'ready' ? s : { ...s, status: 'error', error: apiErrorMessage(err, 'Couldn’t load your activity.') }));
      }
    },
    [m, y],
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  return { ...state, reload };
}

/** Activity → History: one month at a time, or everything, searchable and filterable. */
export function HistoryTab() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const ym = parseYm(params.get('month'));
  const now = currentYm();
  const isCurrentMonth = ymIndex(ym) === ymIndex(now);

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
  const goBy = (by: 1 | -1) => {
    const { month: m, year: y } = shiftMonth(ym.m, ym.y, by);
    const target = { y, m };
    setParam('month', ymIndex(target) === ymIndex(now) ? null : `${target.y}-${String(target.m).padStart(2, '0')}`);
  };

  // The category filter lives in the address (?category=id1,id2) so charts can link straight to it.
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const categoryParam = params.get('category') ?? '';
  const picked = useMemo(() => categoryParam.split(',').filter(Boolean), [categoryParam]);
  const setPicked = (ids: string[]) => setParam('category', ids.length ? ids.join(',') : null);
  const [catSheetOpen, setCatSheetOpen] = useState(false);
  const q = filters.query.trim().toLowerCase();
  const filtersActive = !!q || filters.type !== 'all' || filters.pay !== 'all' || picked.length > 0 || filters.sources.length > 0;
  const clearFilters = () => {
    setFilters(NO_FILTERS);
    setPicked([]);
  };

  // Searching always looks through everything; "All history" browses it.
  const all = params.get('view') === 'all' || q.length > 0;
  const month = useMonth(ym);
  const history = useHistory(all, { q, type: filters.type, method: filters.pay, categories: picked, sources: filters.sources });
  const txns = all ? history.items : month.txns;
  const { status, error } = all ? history : month;
  const reload = (quiet = false) => Promise.all([month.reload(quiet), all ? history.reload(quiet) : null]);
  useDataChanged(() => reload(true));

  const applyFilters = useCallback(
    (list: ActivityTransaction[]) =>
      list.filter(
        (t) =>
          matchesSearch(t, q) &&
          (filters.type === 'all' || t.type === filters.type) &&
          (filters.pay === 'all' || t.paymentMethod === filters.pay) &&
          (picked.length === 0 || picked.includes(t.categoryId)) &&
          (filters.sources.length === 0 || filters.sources.includes(t.source ?? 'manual')),
      ),
    [q, filters, picked],
  );
  // In history the server has already filtered.
  const filtered = useMemo(() => (all ? txns : applyFilters(txns)), [applyFilters, txns, all]);
  const planned = useMemo(() => (isCurrentMonth || all ? applyFilters(month.planned) : []), [applyFilters, month.planned, isCurrentMonth, all]);

  // The numbers on top always describe the list below them.
  const totals = useMemo(() => {
    if (all) return { ...history.totals, net: history.totals.income - history.totals.out };
    const sum = (type: string) => filtered.reduce((s, t) => s + (t.type === type ? t.amount : 0), 0);
    const [income, out] = [sum('income'), sum('expense')];
    return { income, out, net: income - out };
  }, [filtered, all, history.totals]);

  const categories = useMemo<FilterCategory[]>(() => {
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

  const days = useMemo(() => {
    const out: { key: string; items: ActivityTransaction[]; net: number }[] = [];
    for (const t of filtered.slice().sort((a, b) => b.date.localeCompare(a.date))) {
      const key = dayKey(t.date);
      if (out.at(-1)?.key !== key) out.push({ key, items: [], net: 0 });
      const day = out.at(-1)!;
      day.items.push(t);
      day.net += signedAmount(t);
    }
    return out;
  }, [filtered]);

  const [sheet, setSheet] = useState<SheetState>({ mode: 'closed' });
  const [completingId, setCompletingId] = useState<string | null>(null);
  const complete = async (t: ActivityTransaction) => {
    setCompletingId(t.id);
    try {
      await api.post(`/finance/transactions/${t.id}/complete`);
      showToast('Done. It counts toward your balance now.');
      setSheet({ mode: 'closed' });
      dataChanged();
    } catch (err) {
      showToast(apiErrorMessage(err, 'Couldn’t mark it as done.'), 'error');
    } finally {
      setCompletingId(null);
    }
  };
  const row = (t: ActivityTransaction) => (
    <TransactionRow
      key={t.id}
      transaction={t}
      onOpen={() => setSheet({ mode: 'detail', txn: t })}
      onEdit={() => setSheet({ mode: 'edit', txn: t })}
      onDelete={() => setSheet({ mode: 'delete', txn: t })}
      onComplete={t.isPending ? () => void complete(t) : undefined}
      completing={completingId === t.id}
    />
  );

  const count = history.total.toLocaleString('en');
  const monthName = formatMonth(ym.m, ym.y, 'short').split(' ')[0];

  let list;
  if (status === 'loading') list = <ListSkeleton />;
  else if (status === 'error')
    list = <EmptyState icon={AlertTriangle} title="That didn’t load" description={error} action={<Button variant="secondary" onClick={() => void reload()}>Try again</Button>} />;
  else if (txns.length === 0 && planned.length === 0 && !(all && filtersActive))
    list = (
      <EmptyState
        icon={CreditCard}
        title={isCurrentMonth || all ? 'Nothing here yet' : `Quiet ${monthName}`}
        description={isCurrentMonth || all ? 'Snap a receipt or import a statement. We’ll do the typing.' : 'No money moves this month. Either very disciplined or very asleep.'}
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
    );
  else if (filtered.length === 0 && planned.length === 0)
    list = (
      <EmptyState
        icon={SearchX}
        title="No matches"
        description={all ? 'Nothing in your whole history fits that. Try fewer words.' : 'Nothing fits those filters. Loosen them up a little.'}
        action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
      />
    );
  else
    list = (
      <div className="flex flex-col gap-4">
        {planned.length > 0 && (
          <section aria-labelledby="planned-heading" className="flex flex-col gap-1 rounded-lg border border-caution/30 bg-caution/5 p-2">
            <h3 id="planned-heading" className="flex items-center gap-2 px-2 pt-1 pb-1.5 text-sm font-semibold text-text">
              <CalendarClock className="size-4 text-caution" strokeWidth={1.75} aria-hidden="true" />
              Planned
              <span className="text-caption font-normal text-text-3">· not in your balance yet</span>
            </h3>
            <ul className="flex flex-col">{planned.map(row)}</ul>
          </section>
        )}
        {days.map((d) => (
          <section key={d.key} aria-label={dayHeading(d.key, true)}>
            <div className="sticky top-(--topbar-h) z-10 -mx-1 flex items-center justify-between bg-bg/90 px-3 py-2 backdrop-blur-md lg:top-0">
              <h3 className="label-caps text-text-3">{dayHeading(d.key, true)}</h3>
              <span className="text-caption font-medium">
                <Money amount={d.net} kind={d.net > 0 ? 'income' : d.net < 0 ? 'expense' : 'neutral'} className={cn(d.net <= 0 && 'text-text-2')} />
              </span>
            </div>
            <ul className="flex flex-col">{d.items.map(row)}</ul>
          </section>
        ))}
        {all && <LoadMore key={txns.length} history={history} />}
        {filtersActive && !all && (
          <p className="text-center text-caption text-text-3">
            Showing {filtered.length} of {txns.length} this month.
          </p>
        )}
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <HistorySummary
        totals={totals}
        loading={status === 'loading'}
        history={
          all
            ? {
                title: q ? 'Search results' : 'All history',
                count: status === 'ready' ? `${count} ${history.total === 1 ? 'transaction' : 'transactions'}${filtersActive ? ' found' : ''}` : 'Looking…',
                onByMonth: () => {
                  setFilters((f) => ({ ...f, query: '' }));
                  setParam('view', null);
                },
              }
            : null
        }
        month={{
          label: formatMonth(ym.m, ym.y),
          isCurrent: isCurrentMonth,
          canPrev: ymIndex(now) - ymIndex(ym) < MONTHS_BACK,
          canNext: ymIndex(ym) < ymIndex(now),
          onShift: goBy,
          onToday: () => setParam('month', null),
          onAll: () => setParam('view', 'all'),
        }}
      />
      <HistoryFilters
        filters={filters}
        onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))}
        onClear={clearFilters}
        active={filtersActive}
        picked={picked}
        categories={categories}
        onPickCategories={() => setCatSheetOpen(true)}
        sources={sources}
      />
      {list}
      <CategoryFilterSheet open={catSheetOpen} onOpenChange={setCatSheetOpen} categories={categories} selected={picked} onChange={setPicked} />
      <TransactionSheets sheet={sheet} onSheet={setSheet} onComplete={(t) => void complete(t)} completing={sheet.mode !== 'closed' && sheet.mode !== 'add' && completingId === sheet.txn.id} />
    </div>
  );
}
