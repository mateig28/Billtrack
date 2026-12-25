import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Pause, Pencil, Play, Plus, Target, Trash2, Undo2, Zap } from 'lucide-react';
import { ConfirmSheet } from '@/components/budgets/confirm-sheet';
import { SectionError } from '@/components/home/HomeCard';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/context/ToastContext';
import api, { apiErrorMessage } from '@/lib/api';
import { dataChanged, useDataChanged } from '@/lib/events';
import { formatDate, formatMoney } from '@/lib/format';
import { RuleSheet, type Category } from './rule-sheet';
import { describeRule, previewText, RULE_META, type Overview, type Rule, type Run } from './shared';

const RUN_LABEL: Record<Run['status'], string> = { applied: 'Set aside', skipped: 'Skipped', undone: 'Undone', removed: 'Removed' };

/** The log opens with the latest few. */
const RUNS_PREVIEW = 5;

export function AutoSaveTab() {
  const { showToast } = useToast();
  const [data, setData] = useState<Overview | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<{ rule: Rule | null } | null>(null);
  const [deleting, setDeleting] = useState<Rule | null>(null);
  const [busy, setBusy] = useState('');
  const [allRuns, setAllRuns] = useState(false);

  const load = useCallback(async () => {
    try {
      const [overview, cats] = await Promise.all([api.get<Overview>('/autosave'), api.get<Category[]>('/finance/categories')]);
      setData(overview.data);
      setCategories(cats.data);
      setError('');
      // Something was set aside just now: balances elsewhere are out of date.
      if (overview.data.applied) dataChanged();
    } catch (err) {
      setError(apiErrorMessage(err, 'We couldn’t load your rules.'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useDataChanged(load);

  const act = async (key: string, job: () => Promise<unknown>, done: string) => {
    setBusy(key);
    try {
      await job();
      showToast(done);
      dataChanged();
      return true;
    } catch (err) {
      showToast(apiErrorMessage(err), 'error');
      return false;
    } finally {
      setBusy('');
    }
  };

  const names = (ids: string[]) => {
    const found = categories.filter((c) => ids.includes(c.id)).map((c) => c.name);
    if (!found.length) return 'chosen categories';
    return found.length > 2 ? `${found.length} categories` : found.join(' and ');
  };

  if (!data) {
    return error ? (
      <SectionError message={error} onRetry={load} />
    ) : (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-24" />
        <Skeleton className="h-36" />
      </div>
    );
  }

  const hasGoals = data.goals.length > 0;
  const titles = new Map(data.rules.map((r) => [r.id, RULE_META[r.type].title]));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-prose text-sm text-text-2">Rules set money aside for your goals while you get on with life. On paper only: Vireo never moves real money.</p>
        {hasGoals && data.rules.length > 0 && (
          <Button className="shrink-0" onClick={() => setEditing({ rule: null })}>
            <Plus /> New rule
          </Button>
        )}
      </div>

      {!hasGoals && (
        <EmptyState
          icon={Target}
          title="A goal comes first"
          description="Rules need somewhere to put the money. Name the thing you’re saving for, then come back."
          action={
            <Button asChild>
              <Link to="/goals">Create a goal</Link>
            </Button>
          }
        />
      )}

      {hasGoals && !data.rules.length && (
        <EmptyState
          icon={Zap}
          title="Save without thinking about it"
          description="Take 10% on payday, keep the change from every coffee, or tax your late-night deliveries. Pick one and forget it."
          action={
            <Button onClick={() => setEditing({ rule: null })}>
              <Plus /> Set up a rule
            </Button>
          }
        />
      )}

      {data.monthTotal > 0 && (
        <Card className="gap-3">
          <div>
            <p className="label-caps">Auto-saved this month</p>
            <Money amount={data.monthTotal} kind="savings" display className="text-3xl" />
          </div>
          <p className="text-sm text-text-2">Move it in your bank app too, so the money is really out of reach.</p>
          <div>
            <Button
              variant="secondary"
              loading={busy === 'remind'}
              onClick={() => act('remind', () => api.post('/autosave/remind'), 'Reminder added to your notifications')}
            >
              <Bell /> Remind me
            </Button>
          </div>
        </Card>
      )}

      {data.rules.length > 0 && (
        <ul className="grid gap-3 lg:grid-cols-2">
          {data.rules.map((rule) => {
            const meta = RULE_META[rule.type];
            const Icon = meta.icon;
            return (
              <li key={rule.id}>
                <Card className="h-full gap-3 p-4 sm:p-5">
                  <div className="flex items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-soft">
                      <Icon className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-base font-semibold text-text">
                        {meta.title}
                        {!rule.active && <span className="ml-2 text-caption font-medium text-text-3">Paused</span>}
                      </h2>
                      <p className="text-sm text-text-2">{describeRule(rule.type, rule.config, names)}</p>
                      <p className="text-caption text-text-3">
                        {rule.goalName ? `→ ${rule.goalName}` : ''}
                        {rule.capMonthly ? ` · ${formatMoney(rule.usedThisMonth)} of ${formatMoney(rule.capMonthly)} this month` : ''}
                      </p>
                      {!rule.goalName && <p className="text-caption text-caution">Its goal is done or gone. Edit the rule and pick a new one.</p>}
                    </div>
                  </div>
                  <p className="text-caption text-text-2">{previewText(rule.type, rule.preview)}</p>
                  <div className="mt-auto flex gap-2 border-t border-border pt-3">
                    <Button
                      variant="secondary"
                      className="flex-1"
                      loading={busy === rule.id}
                      onClick={() =>
                        act(rule.id, () => api.patch(`/autosave/rules/${rule.id}`, { active: !rule.active }), rule.active ? 'Rule paused' : 'Back on, from today')
                      }
                    >
                      {rule.active ? <Pause /> : <Play />} {rule.active ? 'Pause' : 'Resume'}
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Edit ${meta.title}`} onClick={() => setEditing({ rule })}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Delete ${meta.title}`} onClick={() => setDeleting(rule)}>
                      <Trash2 />
                    </Button>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {data.rules.length > 0 && (
        <section className="flex flex-col gap-3" aria-label="Run log">
          <h2 className="text-base font-semibold text-text">What your rules did</h2>
          {!data.runs.length ? (
            <p className="rounded-md bg-surface-2 p-4 text-sm text-text-2">Nothing yet. Rules count from the day you make them, so the next payday or purchase gets things going.</p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
              {(allRuns ? data.runs : data.runs.slice(0, RUNS_PREVIEW)).map((run) => (
                <li key={run.id} className="flex min-h-16 items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-text">{titles.get(run.ruleId) ?? 'Rule'}</p>
                    <p className="text-caption text-text-3">
                      {formatDate(run.createdAt, { day: 'numeric', month: 'short' })} · {RUN_LABEL[run.status]}
                      {run.note && run.status !== 'undone' ? ` · ${run.note}` : ''}
                    </p>
                  </div>
                  <Money amount={run.amount} kind={run.status === 'applied' ? 'savings' : 'neutral'} className={run.status === 'applied' ? 'text-sm' : 'text-sm text-text-3 line-through'} />
                  {run.status === 'applied' ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Undo this set-aside"
                      loading={busy === run.id}
                      onClick={() => act(run.id, () => api.post(`/autosave/runs/${run.id}/undo`), 'Undone. The money is back in your available balance.')}
                    >
                      <Undo2 />
                    </Button>
                  ) : (
                    <span className="size-11 shrink-0" aria-hidden="true" />
                  )}
                </li>
              ))}
            </ul>
          )}
          {data.runs.length > RUNS_PREVIEW && (
            <Button variant="ghost" className="self-start" onClick={() => setAllRuns((v) => !v)}>
              {allRuns ? 'Show fewer' : `Show all ${data.runs.length}`}
            </Button>
          )}
        </section>
      )}

      <RuleSheet editing={editing} overview={data} categories={categories} onClose={() => setEditing(null)} onSaved={load} />
      <ConfirmSheet
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this rule?"
        description="Money it already set aside stays in your goal."
        confirmLabel="Delete rule"
        loading={busy === 'delete'}
        onConfirm={async () => {
          if (await act('delete', () => api.delete(`/autosave/rules/${deleting!.id}`), 'Rule deleted')) setDeleting(null);
        }}
      />
    </div>
  );
}
