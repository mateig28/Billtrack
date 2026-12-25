import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, PiggyBank, Plus, Target } from 'lucide-react';
import api, { apiErrorMessage } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { dataChanged, useDataChanged } from '@/lib/events';
import { formatMoney } from '@/lib/format';
import { toastWithUndo } from '@/lib/undo';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Segmented } from '@/components/ui/segmented';
import { ConfirmSheet } from '@/components/budgets/confirm-sheet';
import type { BalanceSummary, PaginatedDeposits } from '@/types';
import { AddMoneySheet } from './add-money-sheet';
import { CompletedGoals } from './CompletedGoals';
import { DepositList } from './deposit-list';
import { GoalCard } from './goal-card';
import { GoalSheet } from './goal-sheet';
import type { Deposit, Goal } from './types';

const PAGE_SIZE = 5;

/** Goals → Goals: what you're saving for, what's in the pot, and how it got there. */
export function GoalsTab() {
  const { showToast } = useToast();

  const [goals, setGoals] = useState<Goal[]>([]);
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [balance, setBalance] = useState<BalanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);

  const [goalSheet, setGoalSheet] = useState<{ goal: Goal | null } | null>(null);
  const [moneySheet, setMoneySheet] = useState<{ goal: Goal | null } | null>(null);
  const [completing, setCompleting] = useState<Goal | null>(null);
  const [completeMethod, setCompleteMethod] = useState<'card' | 'cash'>('card');
  const [deletingGoal, setDeletingGoal] = useState<Goal | null>(null);
  const [deletingDeposit, setDeletingDeposit] = useState<Deposit | null>(null);
  const [busy, setBusy] = useState(false);
  const [celebrateId, setCelebrateId] = useState<string | null>(null);
  const goalsRef = useRef<Goal[]>([]);

  const fetchAll = useCallback(async (opts: { quiet?: boolean } = {}) => {
    if (!opts.quiet) setLoading(true);
    setError(null);
    try {
      const [goalsRes, depositsRes, balanceRes] = await Promise.all([
        api.get<Goal[]>('/finance/goals'),
        api.get<PaginatedDeposits>(`/finance/savings-deposits?page=1&limit=${PAGE_SIZE}`),
        api.get<BalanceSummary>('/finance/balance'),
      ]);
      setGoals(goalsRes.data);
      goalsRef.current = goalsRes.data;
      setDeposits(depositsRes.data.data as Deposit[]);
      setPage(1);
      setTotalPages(depositsRes.data.pagination.totalPages);
      setBalance(balanceRes.data);
      return goalsRes.data;
    } catch (err) {
      if (opts.quiet) showToast(apiErrorMessage(err, 'Couldn’t refresh your savings.'), 'error');
      else setError(apiErrorMessage(err, 'We couldn’t load your savings.'));
      return null;
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);
  useDataChanged(() => fetchAll({ quiet: true }));

  const activeGoals = useMemo(() => goals.filter((g) => !g.isCompleted), [goals]);
  const completedGoals = useMemo(() => goals.filter((g) => g.isCompleted), [goals]);
  const goalNames = useMemo(() => Object.fromEntries(goals.map((g) => [g.id, g.name])), [goals]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const next = page + 1;
      const res = await api.get<PaginatedDeposits>(`/finance/savings-deposits?page=${next}&limit=${PAGE_SIZE}`);
      setDeposits((prev) => [...prev, ...(res.data.data as Deposit[])]);
      setPage(next);
    } catch (err) {
      showToast(apiErrorMessage(err, 'Couldn’t load more deposits.'), 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  // After any deposit change: celebrate goals that just crossed 100%
  const refreshAndCelebrate = async (focusGoalId: string | null, amount?: number) => {
    const before = new Map(goalsRef.current.map((g) => [g.id, g.progressPercent]));
    const fresh = await fetchAll({ quiet: true });
    if (!fresh) return;
    const newlyFunded = fresh.find((g) => !g.isCompleted && g.progressPercent >= 100 && (before.get(g.id) ?? 0) < 100);
    if (newlyFunded) {
      setCelebrateId(newlyFunded.id);
      window.setTimeout(() => setCelebrateId(null), 2500);
      toast.success(`${newlyFunded.name} is fully funded!`, {
        description: 'Every bit of it is there. Mark it as bought when you get it.',
        duration: 6000,
      });
    } else if (amount !== undefined) {
      const g = focusGoalId ? fresh.find((x) => x.id === focusGoalId) : null;
      showToast(g ? `${formatMoney(amount)} added to ${g.name}` : `${formatMoney(amount)} added to savings`);
    }
  };

  const move = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= activeGoals.length) return;
    const ordered = [...activeGoals];
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    // Optimistic reorder
    setGoals([...ordered, ...completedGoals]);
    try {
      await api.put('/finance/goals/reorder', { orderedIds: ordered.map((g) => g.id) });
      // Progress can shift between goals when priorities change
      await fetchAll({ quiet: true });
    } catch (err) {
      showToast(apiErrorMessage(err, 'Couldn’t reorder your goals.'), 'error');
      fetchAll({ quiet: true });
    }
  };

  const confirmComplete = async () => {
    if (!completing) return;
    setBusy(true);
    try {
      await api.post(`/finance/goals/${completing.id}/complete`, { paymentMethod: completeMethod });
      toast.success(`You got the ${completing.name}!`, { description: 'Logged as an expense in Activity. Onto the next one.' });
      setCompleting(null);
      dataChanged();
    } catch (err) {
      showToast(apiErrorMessage(err, 'Couldn’t mark that as bought.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteGoal = async () => {
    if (!deletingGoal) return;
    setBusy(true);
    try {
      await api.delete(`/finance/goals/${deletingGoal.id}`);
      showToast(`${deletingGoal.name} deleted`);
      setDeletingGoal(null);
      dataChanged();
    } catch (err) {
      showToast(apiErrorMessage(err, 'Couldn’t delete that goal.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteDeposit = async () => {
    if (!deletingDeposit) return;
    setBusy(true);
    try {
      const { data } = await api.delete<{ undo: string }>(`/finance/savings-deposits/${deletingDeposit.id}`);
      toastWithUndo('Deposit deleted', data.undo);
      setDeletingDeposit(null);
      dataChanged();
    } catch (err) {
      showToast(apiErrorMessage(err, 'Couldn’t delete that deposit.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      {loading ? (
        <SavingsSkeleton />
      ) : error ? (
        <EmptyState
          icon={AlertTriangle}
          title="Savings didn’t load"
          description={error}
          action={
            <Button variant="secondary" size="md" onClick={() => fetchAll()}>
              Try again
            </Button>
          }
        />
      ) : (
        <>
          <section aria-label="Savings summary" className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-2">
              <span className="label-caps flex items-center gap-1.5">
                <PiggyBank className="size-3.5" strokeWidth={1.75} aria-hidden="true" /> Total saved
              </span>
              <Money amount={balance?.totalSavings ?? 0} display countUp className="text-3xl text-brand-soft" />
              <span className="text-caption text-text-3">
                {(balance?.available ?? 0) > 0 ? (
                  <>
                    <Money amount={balance!.available} decimals={0} className="font-medium text-text-2" /> in your balance could join it.
                  </>
                ) : (
                  'Nothing spare right now. That’s okay, it’s a long game.'
                )}
              </span>
            </div>
            <div className="flex gap-2 max-sm:[&>button]:flex-1">
              <Button variant="secondary" onClick={() => setGoalSheet({ goal: null })}>
                <Target /> New goal
              </Button>
              <Button onClick={() => setMoneySheet({ goal: null })}>
                <Plus /> Add to savings
              </Button>
            </div>
          </section>

          {/* Goals */}
          <section aria-labelledby="goals-heading" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="goals-heading" className="label-caps">
                Your goals
              </h2>
              {activeGoals.length > 1 && <span className="text-caption text-text-3">#1 gets filled first</span>}
            </div>
            {activeGoals.length === 0 ? (
              <EmptyState
                icon={Target}
                title="Nothing to save for… yet"
                description="A goal turns “I should save” into “I’m 40% to a new laptop”. Way more fun."
                action={
                  <Button size="md" onClick={() => setGoalSheet({ goal: null })}>
                    <Plus /> Create a goal
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {activeGoals.map((g, i) => (
                  <GoalCard
                    key={g.id}
                    goal={g}
                    rank={i + 1}
                    isFirst={i === 0}
                    isLast={i === activeGoals.length - 1}
                    celebrate={celebrateId === g.id}
                    onMoveUp={() => move(i, -1)}
                    onMoveDown={() => move(i, 1)}
                    onAddMoney={() => setMoneySheet({ goal: g })}
                    onEdit={() => setGoalSheet({ goal: g })}
                    onComplete={() => {
                      setCompleteMethod('card');
                      setCompleting(g);
                    }}
                    onDelete={() => setDeletingGoal(g)}
                  />
                ))}
              </div>
            )}
          </section>

          <CompletedGoals goals={completedGoals} />

          {/* Deposits */}
          <section aria-labelledby="deposits-heading" className="flex flex-col gap-3">
            <h2 id="deposits-heading" className="label-caps">
              Deposit history
            </h2>
            {deposits.length === 0 ? (
              <EmptyState
                icon={PiggyBank}
                title="No deposits yet"
                description="Small amounts count too. Future you is keeping score."
                action={
                  <Button variant="secondary" size="md" onClick={() => setMoneySheet({ goal: null })}>
                    <Plus /> Add to savings
                  </Button>
                }
              />
            ) : (
              <>
                <DepositList deposits={deposits} goalNames={goalNames} onDelete={setDeletingDeposit} />
                {page < totalPages && (
                  <Button variant="ghost" size="md" className="self-center" onClick={loadMore} loading={loadingMore}>
                    Show older deposits
                  </Button>
                )}
              </>
            )}
          </section>
        </>
      )}

      <GoalSheet
        open={!!goalSheet}
        goal={goalSheet?.goal ?? null}
        onOpenChange={(o) => !o && setGoalSheet(null)}
        onSaved={() => fetchAll({ quiet: true })}
      />

      <AddMoneySheet
        open={!!moneySheet}
        goal={moneySheet?.goal ?? null}
        activeGoals={activeGoals}
        onOpenChange={(o) => !o && setMoneySheet(null)}
        onSaved={(goalId, amount) => refreshAndCelebrate(goalId, amount)}
      />

      <ConfirmSheet
        open={!!completing}
        onOpenChange={(o) => !o && setCompleting(null)}
        title={`Bought the ${completing?.name ?? 'thing'}?`}
        description={
          completing
            ? `We’ll log ${formatMoney(completing.targetAmount)} as an expense in Activity and take it out of your savings. The goal moves to “Completed”.`
            : undefined
        }
        tone="primary"
        confirmLabel="Yes, I bought it"
        cancelLabel="Not yet"
        loading={busy}
        onConfirm={confirmComplete}
      >
        <div className="flex flex-col gap-1.5">
          <span className="text-caption font-medium text-text-2">Paid with</span>
          <Segmented
            label="Paid with"
            block
            value={completeMethod}
            onChange={setCompleteMethod}
            options={[
              { value: 'card', label: 'Card' },
              { value: 'cash', label: 'Cash' },
            ]}
          />
        </div>
      </ConfirmSheet>

      <ConfirmSheet
        open={!!deletingGoal}
        onOpenChange={(o) => !o && setDeletingGoal(null)}
        title={`Delete ${deletingGoal?.name ?? 'this goal'}?`}
        description="The money you saved stays in savings and flows to your other goals."
        confirmLabel="Delete goal"
        loading={busy}
        onConfirm={confirmDeleteGoal}
      />

      <ConfirmSheet
        open={!!deletingDeposit}
        onOpenChange={(o) => !o && setDeletingDeposit(null)}
        title="Delete this deposit?"
        description={
          deletingDeposit
            ? `${formatMoney(deletingDeposit.amount)} goes back to your balance and your goals shrink a little.`
            : undefined
        }
        confirmLabel="Delete deposit"
        loading={busy}
        onConfirm={confirmDeleteDeposit}
      />
    </div>
  );
}

function SavingsSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading savings">
      <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-5">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-9 w-36" />
        <Skeleton className="h-3 w-48" />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4">
            <div className="flex items-center gap-4">
              <Skeleton className="size-17 rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
