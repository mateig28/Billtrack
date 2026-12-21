import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, ChevronRight, FileUp, PenLine, type LucideIcon } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { TransactionForm } from '@/components/TransactionForm';

export const DATA_CHANGED_EVENT = 'vireo:data-changed';

interface AddSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface Option {
  icon: LucideIcon;
  label: string;
  hint: string;
  onSelect: () => void;
}

/** The "+" menu: add manually, snap a receipt or import a statement. */
export function AddSheet({ open, onOpenChange }: AddSheetProps) {
  const navigate = useNavigate();
  const [manual, setManual] = useState(false);

  const close = () => {
    onOpenChange(false);
    setManual(false);
  };

  const options: Option[] = [
    { icon: PenLine, label: 'Add manually', hint: 'Ten seconds, tops', onSelect: () => setManual(true) },
    { icon: Camera, label: 'Snap a receipt', hint: 'We read it, you check it', onSelect: () => { close(); navigate('/snap'); } },
    { icon: FileUp, label: 'Import a statement', hint: 'A CSV from your bank app', onSelect: () => { close(); navigate('/import'); } },
  ];

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => (o ? onOpenChange(true) : close())}
      title={manual ? 'Add a transaction' : 'Add money moves'}
      description={manual ? undefined : 'Pick the fastest way. We do the typing where we can.'}
    >
      {manual ? (
        <div className="vireo-legacy-form">
          <TransactionForm
            presetType="expense"
            compact
            onSuccess={() => {
              window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
              close();
            }}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {options.map(({ icon: Icon, label, hint, onSelect }) => (
            <button
              key={label}
              type="button"
              onClick={onSelect}
              className="group flex min-h-16 items-center gap-3.5 rounded-lg border border-border bg-surface-2 p-3 text-left outline-none transition-colors duration-(--dur-fast) ease-vireo hover:border-border-strong hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-md bg-brand-tint text-brand-soft">
                <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="flex flex-1 flex-col">
                <span className="text-sm font-semibold text-text">{label}</span>
                <span className="text-caption text-text-3">{hint}</span>
              </span>
              <ChevronRight className="size-4 text-text-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}
