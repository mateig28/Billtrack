import { useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowLeft, ArrowLeftRight, Check, ChevronDown, CopyX, Minus, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui/money';
import { CategoryIcon, categoryTint } from '@/lib/categories';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { CategoryBubble } from '@/components/activity/TransactionRow';
import { iconColor } from '@/components/activity/shared';
import { CategoryPickerSheet } from './CategoryPickerSheet';
import { localDate, merchantSlot, type ImportCategory, type PreviewSummary, type ReviewRow } from './types';

interface ReviewStepProps {
  rows: ReviewRow[];
  summary: PreviewSummary;
  categories: ImportCategory[];
  aiNote: string | null;
  importing: boolean;
  onSetIncluded: (indexes: number[], included: boolean) => void;
  onSetCategory: (slot: string, categoryId: string) => void;
  onBack: () => void;
  onImport: () => void;
}

const LOW_CONFIDENCE = 0.7;

export function ReviewStep({ rows, summary, categories, aiNote, importing, onSetIncluded, onSetCategory, onBack, onImport }: ReviewStepProps) {
  const [picker, setPicker] = useState<ReviewRow | null>(null);
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const regular = rows.filter((r) => !r.duplicate && !r.isTransfer);
  const duplicates = rows.filter((r) => r.duplicate);
  const transfers = rows.filter((r) => !r.duplicate && r.isTransfer);
  const selected = rows.filter((r) => r.included);
  const moneyIn = selected.filter((r) => r.type === 'income').reduce((s, r) => s + r.amount, 0);
  const moneyOut = selected.filter((r) => r.type === 'expense').reduce((s, r) => s + r.amount, 0);
  const checkMe = selected.filter((r) => r.confidence < LOW_CONFIDENCE).length;

  const groups = useMemo(() => {
    const map = new Map<string, ReviewRow[]>();
    for (const r of regular) map.set(r.categoryId, [...(map.get(r.categoryId) ?? []), r]);
    return [...map.entries()]
      .map(([id, items]) => ({
        category: catById.get(id),
        id,
        items: items.sort((a, b) => b.date.localeCompare(a.date)),
        total: items.reduce((s, r) => s + (r.type === 'income' ? r.amount : -r.amount), 0),
      }))
      .sort((a, b) => {
        const ai = a.items[0]?.type === 'income' ? 1 : 0;
        const bi = b.items[0]?.type === 'income' ? 1 : 0;
        return ai - bi || Math.abs(b.total) - Math.abs(a.total);
      });
  }, [regular, catById]);

  const pickerCount = picker ? rows.filter((r) => merchantSlot(r) === merchantSlot(picker)).length : 0;
  const range =
    summary.from === summary.to
      ? formatDate(localDate(summary.from))
      : `${formatDate(localDate(summary.from), { day: 'numeric', month: 'short' })} – ${formatDate(localDate(summary.to))}`;

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Summary" className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <SummaryPill tone="brand">
            {regular.length === 0 ? (
              'Nothing new'
            ) : (
              <>
                <span className="tabular font-semibold">{regular.length}</span> new {regular.length === 1 ? 'transaction' : 'transactions'}
              </>
            )}
          </SummaryPill>
          {summary.duplicates > 0 && (
            <SummaryPill>
              <span className="tabular font-semibold">{summary.duplicates}</span> {summary.duplicates === 1 ? 'duplicate' : 'duplicates'} skipped
            </SummaryPill>
          )}
          {summary.transfers > 0 && (
            <SummaryPill>
              <span className="tabular font-semibold">{summary.transfers}</span> {summary.transfers === 1 ? 'transfer' : 'transfers'} excluded
            </SummaryPill>
          )}
          {summary.skippedUnreadable > 0 && (
            <SummaryPill>
              <span className="tabular font-semibold">{summary.skippedUnreadable}</span> unreadable {summary.skippedUnreadable === 1 ? 'line' : 'lines'} left out
            </SummaryPill>
          )}
        </div>
        <p className="text-caption text-text-3">{range}</p>
      </section>

      {aiNote && (
        <div className="flex items-start gap-2.5 rounded-md border border-caution/30 bg-caution/10 px-3.5 py-3 text-sm text-text">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-caution" strokeWidth={1.75} aria-hidden="true" />
          <span>{aiNote}</span>
        </div>
      )}
      {checkMe > 0 && !aiNote && (
        <p className="inline-flex items-center gap-1.5 text-sm text-text-2">
          <AlertTriangle className="size-4 text-caution" strokeWidth={1.75} aria-hidden="true" />
          {checkMe === 1 ? '1 row needs a quick look.' : `${checkMe} rows need a quick look.`} Tap a category to change it.
        </p>
      )}

      {regular.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border-strong px-6 py-10 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-brand-tint text-brand-soft">
            <Check className="size-5.5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <h3 className="font-display-tight text-xl text-text">Nothing new here</h3>
          <p className="max-w-sm text-sm text-text-2">
            Every line in this file is already in Vireo{transfers.length ? ' or is a transfer' : ''}. You can still add any of them from the sections below.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {groups.map((g) => (
            <CategoryGroup
              key={g.id}
              name={g.category?.name ?? 'Other'}
              icon={g.category?.icon ?? null}
              color={g.category?.color ?? null}
              items={g.items}
              total={g.total}
              onSetIncluded={onSetIncluded}
              onPick={setPicker}
              catById={catById}
            />
          ))}
        </div>
      )}

      {transfers.length > 0 && (
        <CollapsedSection
          icon={<ArrowLeftRight className="size-4.5" strokeWidth={1.75} aria-hidden="true" />}
          title="Transfers & top-ups"
          hint="Money moving between your own accounts. Left out so it doesn’t count as income or spending."
          items={transfers}
          onSetIncluded={onSetIncluded}
          onPick={setPicker}
          catById={catById}
        />
      )}
      {duplicates.length > 0 && (
        <CollapsedSection
          icon={<CopyX className="size-4.5" strokeWidth={1.75} aria-hidden="true" />}
          title="Duplicates"
          hint="Already in Vireo or repeated in this file. Skipped so nothing counts twice."
          items={duplicates}
          onSetIncluded={onSetIncluded}
          onPick={setPicker}
          catById={catById}
        />
      )}

      <div className="sticky bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+0.75rem)] z-20 mt-2 lg:bottom-6">
        <div className="flex flex-col gap-3 rounded-lg border border-border-strong bg-surface/95 p-3 shadow-float backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <div className="flex items-center justify-between gap-4 sm:justify-start">
            <div className="flex flex-col">
              <span className="label-caps">In</span>
              <Money amount={moneyIn} kind="income" className="text-sm font-semibold" />
            </div>
            <div className="flex flex-col">
              <span className="label-caps">Out</span>
              <Money amount={moneyOut} kind="expense" className="text-sm font-semibold" />
            </div>
            <Button variant="ghost" size="sm" onClick={onBack} disabled={importing} className="sm:hidden">
              <ArrowLeft aria-hidden="true" />
              Columns
            </Button>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onBack} disabled={importing} className="hidden sm:inline-flex">
              <ArrowLeft aria-hidden="true" />
              Columns
            </Button>
            <Button onClick={onImport} loading={importing} disabled={selected.length === 0} block className="sm:w-auto">
              {selected.length === 0 ? 'Pick something to import' : `Import ${selected.length} ${selected.length === 1 ? 'transaction' : 'transactions'}`}
            </Button>
          </div>
        </div>
      </div>

      {picker && (
        <CategoryPickerSheet
          open={!!picker}
          onOpenChange={(o) => !o && setPicker(null)}
          merchant={picker.cleanName}
          count={pickerCount}
          type={picker.type}
          categories={categories}
          selected={picker.categoryId}
          onPick={(id) => {
            onSetCategory(merchantSlot(picker), id);
            setPicker(null);
          }}
        />
      )}
    </div>
  );
}

function SummaryPill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'brand' }) {
  return (
    <span
      className={cn(
        'inline-flex h-8 items-center gap-1 rounded-full border px-3 text-caption',
        tone === 'brand' ? 'border-brand-soft/40 bg-brand-tint text-brand-soft' : 'border-border bg-surface text-text-2',
      )}
    >
      {children}
    </span>
  );
}

interface GroupProps {
  name: string;
  icon: string | null;
  color: string | null;
  items: ReviewRow[];
  total: number;
  catById: Map<string, ImportCategory>;
  onSetIncluded: (indexes: number[], included: boolean) => void;
  onPick: (row: ReviewRow) => void;
}

function CategoryGroup({ name, icon, color, items, total, catById, onSetIncluded, onPick }: GroupProps) {
  const included = items.filter((r) => r.included).length;
  const state = included === 0 ? 'none' : included === items.length ? 'all' : 'some';
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-surface" aria-label={name}>
      <header className="flex items-center gap-3 border-b border-border px-3 py-2.5 sm:px-4">
        <CheckBox
          state={state}
          label={state === 'all' ? `Leave out all ${name}` : `Include all ${name}`}
          onClick={() => onSetIncluded(items.map((r) => r.index), state !== 'all')}
        />
        <CategoryBubble icon={icon} color={color} />
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 className="truncate text-sm font-semibold text-text">{name}</h3>
          <span className="text-caption text-text-3">
            <span className="tabular">{included}</span> of <span className="tabular">{items.length}</span> selected
          </span>
        </div>
        <Money amount={Math.abs(total)} kind={total >= 0 ? 'income' : 'expense'} className="text-sm font-semibold" />
      </header>
      <ul className="divide-y divide-border">
        {items.map((r) => (
          <ImportRow key={r.index} row={r} category={catById.get(r.categoryId)} onSetIncluded={onSetIncluded} onPick={onPick} />
        ))}
      </ul>
    </section>
  );
}

interface CollapsedSectionProps {
  icon: ReactNode;
  title: string;
  hint: string;
  items: ReviewRow[];
  catById: Map<string, ImportCategory>;
  onSetIncluded: (indexes: number[], included: boolean) => void;
  onPick: (row: ReviewRow) => void;
}

function CollapsedSection({ icon, title, hint, items, catById, onSetIncluded, onPick }: CollapsedSectionProps) {
  const [open, setOpen] = useState(false);
  const included = items.filter((r) => r.included).length;
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-surface">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-14 w-full items-center gap-3 px-3 py-3 text-left outline-none transition-colors duration-(--dur-fast) ease-vireo hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-4"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-3 text-text-2">{icon}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-semibold text-text">
            {title} <span className="tabular font-normal text-text-3">· {items.length}</span>
          </span>
          <span className="text-caption text-text-3">{included > 0 ? `${included} added back in` : hint}</span>
        </span>
        <ChevronDown className={cn('size-5 shrink-0 text-text-3 transition-transform duration-(--dur-fast) ease-vireo', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <>
          <p className="border-t border-border px-3 py-2 text-caption text-text-3 sm:px-4">{hint} Switch any back on to import it.</p>
          <ul className="divide-y divide-border border-t border-border">
            {items.map((r) => (
              <ImportRow key={r.index} row={r} category={catById.get(r.categoryId)} onSetIncluded={onSetIncluded} onPick={onPick} showFlag />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

interface ImportRowProps {
  row: ReviewRow;
  category?: ImportCategory;
  showFlag?: boolean;
  onSetIncluded: (indexes: number[], included: boolean) => void;
  onPick: (row: ReviewRow) => void;
}

function ImportRow({ row: r, category, showFlag, onSetIncluded, onPick }: ImportRowProps) {
  const low = r.confidence < LOW_CONFIDENCE;
  return (
    <li className={cn('flex items-center gap-3 px-3 py-2.5 sm:px-4', !r.included && 'opacity-60', low && r.included && 'bg-caution/6')}>
      <CheckBox
        state={r.included ? 'all' : 'none'}
        label={r.included ? `Leave out ${r.cleanName}` : `Include ${r.cleanName}`}
        onClick={() => onSetIncluded([r.index], !r.included)}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className="truncate text-sm font-medium text-text" title={r.description}>
            {r.cleanName}
          </span>
          <Money amount={r.amount} kind={r.type === 'income' ? 'income' : 'expense'} className="text-sm font-semibold" />
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-caption text-text-3 tabular">{formatDate(localDate(r.date), { day: 'numeric', month: 'short' })}</span>
          <button
            type="button"
            onClick={() => onPick(r)}
            aria-label={`Category: ${category?.name ?? 'Other'}. Change category for ${r.cleanName}`}
            className="-my-1 inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border border-border px-2.5 text-caption text-text-2 outline-none transition-colors duration-(--dur-fast) ease-vireo hover:border-border-strong hover:text-text focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="grid size-4 shrink-0 place-items-center rounded-full" style={{ backgroundColor: categoryTint(category?.color, 22), color: iconColor(category?.color) }}>
              <CategoryIcon icon={category?.icon} size={10} />
            </span>
            <span className="truncate">{category?.name ?? 'Other'}</span>
            <ChevronDown className="size-3 shrink-0 text-text-3" aria-hidden="true" />
          </button>
          {low && (
            <span className="inline-flex items-center gap-1 rounded-full bg-caution/14 px-2 py-0.5 text-xs font-semibold text-caution">
              <AlertTriangle className="size-3" strokeWidth={2} aria-hidden="true" />
              Check me
            </span>
          )}
          {showFlag && r.duplicate && (
            <span className="text-caption text-text-3">{r.duplicate === 'existing' ? 'Already in Vireo' : 'Repeated in file'}</span>
          )}
          {r.isFee && <span className="text-caption text-text-3">Bank fee</span>}
        </div>
      </div>
    </li>
  );
}

function CheckBox({ state, label, onClick }: { state: 'all' | 'some' | 'none'; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={state === 'all' ? true : state === 'some' ? 'mixed' : false}
      aria-label={label}
      onClick={onClick}
      className="-m-2 grid size-11 shrink-0 place-items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        aria-hidden="true"
        className={cn(
          'grid size-5 place-items-center rounded-xs border transition-colors duration-(--dur-fast) ease-vireo',
          state === 'none' ? 'border-border-strong bg-surface-2' : 'border-brand bg-brand text-on-brand',
        )}
      >
        {state === 'all' && <Check className="size-3.5" strokeWidth={2.5} />}
        {state === 'some' && <Minus className="size-3.5" strokeWidth={2.5} />}
      </span>
    </button>
  );
}
