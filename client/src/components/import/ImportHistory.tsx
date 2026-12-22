import { useState } from 'react';
import { Camera, FileText, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmSheet } from '@/components/budgets/confirm-sheet';
import { formatDate } from '@/lib/format';
import type { ImportBatch } from './types';

interface ImportHistoryProps {
  batches: ImportBatch[] | null;
  error: string | null;
  undoingId: string | null;
  onRetry: () => void;
  onUndo: (batch: ImportBatch) => void;
}

/** Recent imports, with Undo for the first 24 hours. */
export function ImportHistory({ batches, error, undoingId, onRetry, onUndo }: ImportHistoryProps) {
  const [confirm, setConfirm] = useState<ImportBatch | null>(null);

  return (
    <section id="history" aria-labelledby="import-history-title" className="flex scroll-mt-24 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="import-history-title" className="font-display-tight text-xl text-text">
          Import history
        </h2>
        <p className="text-sm text-text-2">Changed your mind? You can undo an import for 24 hours.</p>
      </div>

      {error ? (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-text-2">{error}</p>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            <RotateCw aria-hidden="true" />
            Try again
          </Button>
        </div>
      ) : batches === null ? (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading import history">
          {[0, 1].map((i) => (
            <div key={i} className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-3.5 w-40" />
                <Skeleton className="h-3 w-28" />
              </div>
            </div>
          ))}
        </div>
      ) : batches.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border-strong px-4 py-6 text-center text-sm text-text-2">
          No imports yet. Your first one will show up here.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {batches.map((b) => {
            const Icon = b.source === 'snap' ? Camera : FileText;
            return (
              <li key={b.id} className="flex items-center gap-3 px-3 py-3 sm:px-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-3 text-text-2">
                  <Icon className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium text-text">{b.label}</span>
                  <span className="text-caption text-text-3">
                    {formatDate(b.createdAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} ·{' '}
                    <span className="tabular">{b.importedCount}</span> added
                    {b.duplicateCount > 0 && (
                      <>
                        {' '}
                        · <span className="tabular">{b.duplicateCount}</span> skipped
                      </>
                    )}
                  </span>
                </div>
                {b.canUndo && b.importedCount > 0 && (
                  <Button variant="ghost" size="sm" onClick={() => setConfirm(b)} loading={undoingId === b.id}>
                    Undo
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmSheet
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Undo this import?"
        description={confirm ? `We’ll remove the ${confirm.importedCount} ${confirm.importedCount === 1 ? 'transaction' : 'transactions'} from “${confirm.label}”.` : undefined}
        confirmLabel="Undo import"
        onConfirm={() => {
          if (confirm) onUndo(confirm);
          setConfirm(null);
        }}
      />
    </section>
  );
}
