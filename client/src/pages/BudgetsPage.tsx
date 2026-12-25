import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Plus, Sparkles, Wallet } from 'lucide-react';
import api, { apiErrorMessage } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { dataChanged, useDataChanged } from '@/lib/events';
import { formatMoney, formatMonth } from '@/lib/format';
import { toastWithUndo } from '@/lib/undo';
import { CategoryIcon, categoryColor, categoryTint } from '@/lib/categories';
import { ActivityTabs } from '@/components/shell/ActivityTabs';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Money } from '@/components/ui/money';
import { ProgressBar } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { MonthSwitcher } from '@/components/ui/month-switcher';
import { BudgetCard, budgetStatus } from '@/components/budgets/budget-card';
import { BudgetSheet, type BudgetSheetMode } from '@/components/budgets/budget-sheet';
import { SuggestSheet } from '@/components/budgets/suggest-sheet';
import { ConfirmSheet } from '@/components/budgets/confirm-sheet';
import { cn } from '@/lib/utils';
import type { BudgetEntry, Category, MonthlySummary } from '@/types';

const UNBUDGETED_PREVIEW = 4;

export function BudgetsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());

  const [budgets, setBudgets] = useState<BudgetEntry[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [sheet, setSheet] = useState<BudgetSheetMode | null>(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [toDelete, setToDelete] = useState<BudgetEntry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [allUnbudgeted, setAllUnbudgeted] = useState(false);

  /** Flipping through months quickly: only the last one asked for may show. */
  const latest = useRef(0);
  const fetchData = useCallback(async (quiet = false) => {
    const request = ++latest.current;
    if (!quiet) {
      setLoading(true);
      setError(null);
    }
    try {
      const [budgetsRes, catsRes, summaryRes] = await Promise.all([
        api.get<BudgetEntry[]>(`/finance/budgets?month=${month}&year=${year}`),
        api.get<Category[]>('/finance/categories'),
        api.get<MonthlySummary>(`/finance/summary?month=${month}&year=${year}`),
      ]);
      if (request !== latest.current) return;
      setBudgets(budgetsRes.data);
      setCategories(catsRes.data);
      setSummary(summaryRes.data);
    } catch (err) {
      // A failed quiet refresh keeps what is on screen.
      if (request === latest.current && !quiet) setError(apiErrorMessage(err, 'We couldn’t load your budgets.'));
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);
  useDataChanged(() => fetchData(true));

  // Sort: most at-risk first
  const sorted = useMemo(
    () => [...budgets].sort((a, b) => b.spent / (b.amount || 1) - a.spent / (a.amount || 1)),
    [budgets],
  );

  const expenseCats = categories.filter((c) => c.type === 'expense');
  const available = expenseCats.filter((c) => !budgets.some((b) => b.categoryId === c.id));
  const spentByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    summary?.byCategory.forEach((s) => (map[s.categoryId] = s.total));
    return map;
  }, [summary]);
  const unbudgetedSpending = available
    .map((c) => ({ c, spent: spentByCategory[c.id] ?? 0 }))
    .filter((r) => r.spent > 0)
    .sort((a, b) => b.spent - a.spent);

  const totalBudgeted = budgets.reduce((s, b) => s + b.amount, 0);
  const totalSpent = budgets.reduce((s, b) => s + b.spent, 0);
  const overall = budgetStatus(totalSpent, totalBudgeted);
  const overCount = budgets.filter((b) => b.spent > b.amount).length;

  const isThisMonth = month === now.getMonth() + 1 && year === now.getFullYear();
  const daysInMonth = new Date(year, month, 0).getDate();
  const daysLeft = isThisMonth ? daysInMonth - now.getDate() + 1 : undefined;
  const maxMonth = (() => {
    const d = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return { month: d.getMonth() + 1, year: d.getFullYear() };
  })();

  const monthIncome = summary?.totalIncome ?? 0;
  const income = monthIncome > 0 ? monthIncome : user?.monthlyIncome ?? 0;
  const incomeSource = monthIncome > 0 ? 'month' : 'profile';

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      const { data } = await api.delete<{ undo: string }>(`/finance/budgets/${toDelete.id}`);
      toastWithUndo(`${toDelete.category.name} budget removed`, data.undo);
      setToDelete(null);
      dataChanged();
    } catch (err) {
      showToast(apiErrorMessage(err, 'Couldn’t delete that budget.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      <PageHeader title="Budgets" description="Set a limit per category. We’ll tell you when you’re cutting it close." />
      <ActivityTabs />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <MonthSwitcher
          month={month}
          year={year}
          max={maxMonth}
          onChange={(m, y) => {
            setMonth(m);
            setYear(y);
          }}
        />
        <div className="flex gap-2 max-sm:[&>button]:flex-1">
          <Button variant="secondary" onClick={() => setSuggestOpen(true)} disabled={loading || !!error}>
            <Sparkles /> Suggest
          </Button>
          <Button onClick={() => setSheet({ kind: 'add' })} disabled={loading || !!error}>
            <Plus /> Add budget
          </Button>
        </div>
      </div>

      {loading ? (
        <BudgetsSkeleton />
      ) : error ? (
        <EmptyState
          icon={AlertTriangle}
          title="Budgets didn’t load"
          description={error}
          action={
            <Button variant="secondary" size="md" onClick={() => fetchData()}>
              Try again
            </Button>
          }
        />
      ) : (
        <>
          {budgets.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title={`No budgets for ${formatMonth(month, year, 'long')}`}
              description="A budget is just a promise to future you. Start with the category that keeps surprising you."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button size="md" onClick={() => setSheet({ kind: 'add' })}>
                    <Plus /> Add a budget
                  </Button>
                  <Button variant="secondary" size="md" onClick={() => setSuggestOpen(true)}>
                    <Sparkles /> Suggest from my income
                  </Button>
                </div>
              }
            />
          ) : (
            <>
              <Card className="gap-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <span className="label-caps">{isThisMonth ? 'Spent this month' : 'Spent'}</span>
                    <p className="flex flex-wrap items-baseline gap-x-2">
                      <Money amount={totalSpent} display className="text-3xl text-text" />
                      <span className="text-sm text-text-3">
                        of <Money amount={totalBudgeted} decimals={0} /> budgeted
                      </span>
                    </p>
                  </div>
                  <span
                    className={cn(
                      'tabular rounded-full px-2.5 py-1 text-xs font-semibold',
                      overall.tone === 'negative' && 'bg-negative/14 text-negative',
                      overall.tone === 'caution' && 'bg-caution/14 text-caution',
                      overall.tone === 'brand' && 'bg-brand-tint text-brand-soft',
                    )}
                  >
                    {Math.round(overall.pct)}%
                  </span>
                </div>
                <ProgressBar value={overall.pct} tone={overall.tone} className="h-2.5" aria-label="Total budget used" />
                <p className="text-caption text-text-2">
                  {totalSpent > totalBudgeted
                    ? `${formatMoney(totalSpent - totalBudgeted)} over across all budgets.`
                    : `${formatMoney(totalBudgeted - totalSpent)} left${daysLeft ? ` with ${daysLeft} day${daysLeft === 1 ? '' : 's'} to go` : ''}.`}
                  {overCount > 0 && ` ${overCount} ${overCount === 1 ? 'category is' : 'categories are'} over.`}
                </p>
              </Card>

              <section aria-labelledby="budgets-list" className="flex flex-col gap-3">
                <h2 id="budgets-list" className="label-caps">
                  Your budgets
                </h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {sorted.map((b) => (
                    <BudgetCard
                      key={b.id}
                      budget={b}
                      daysLeft={daysLeft}
                      onEdit={() => setSheet({ kind: 'edit', budget: b })}
                      onDelete={() => setToDelete(b)}
                    />
                  ))}
                </div>
              </section>
            </>
          )}

          {unbudgetedSpending.length > 0 && (
            <section aria-labelledby="budgets-unbudgeted" className="flex flex-col gap-3">
              <div className="flex flex-col gap-0.5">
                <h2 id="budgets-unbudgeted" className="label-caps">
                  No limit yet
                </h2>
                <p className="text-caption text-text-3">Money went here this month without a budget watching.</p>
              </div>
              <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
                {(allUnbudgeted ? unbudgetedSpending : unbudgetedSpending.slice(0, UNBUDGETED_PREVIEW)).map(({ c, spent }) => (
                  <li key={c.id} className="flex items-center gap-3 px-4 py-2.5">
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-full"
                      style={{ background: categoryTint(c.color, 18), color: categoryColor(c.color) }}
                    >
                      <CategoryIcon icon={c.icon} size={17} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm text-text">{c.name}</span>
                    <Money amount={spent} className="text-sm text-text-2" />
                    <Button
                      variant="ghost"
                      size="md"
                      className="h-11 text-brand-soft"
                      onClick={() => setSheet({ kind: 'add', categoryId: c.id })}
                    >
                      Set limit<span className="sr-only"> for {c.name}</span>
                    </Button>
                  </li>
                ))}
              </ul>
              {unbudgetedSpending.length > UNBUDGETED_PREVIEW && (
                <Button variant="ghost" className="self-start" onClick={() => setAllUnbudgeted((v) => !v)}>
                  {allUnbudgeted ? 'Show fewer' : `Show all ${unbudgetedSpending.length}`}
                </Button>
              )}
            </section>
          )}
        </>
      )}

      <BudgetSheet
        mode={sheet}
        onClose={() => setSheet(null)}
        available={available}
        month={month}
        year={year}
        spentByCategory={spentByCategory}
        onSaved={dataChanged}
      />

      <SuggestSheet
        open={suggestOpen}
        onOpenChange={setSuggestOpen}
        available={available}
        income={income}
        incomeSource={incomeSource}
        month={month}
        year={year}
        onSaved={dataChanged}
      />

      <ConfirmSheet
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete the ${toDelete?.category.name ?? ''} budget?`}
        description="Your transactions stay put. Only the limit goes away."
        confirmLabel="Delete budget"
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

function BudgetsSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading budgets">
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-2.5 w-full" />
        <Skeleton className="h-3 w-40" />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
            <Skeleton className="h-2 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
