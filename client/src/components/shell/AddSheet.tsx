import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { HandCoins, Mic, Users, type LucideIcon } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { useAuth } from '@/context/AuthContext';
import { dataChanged, SPEAK_EVENT } from '@/lib/events';
import { LOG_WAYS } from '@/lib/logging';
import { loggingOrder } from '@/lib/personalize';
import { TransactionForm } from '@/components/TransactionForm';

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

/** The "+" menu: every way to get money moves into Vireo, the favourite first. */
export function AddSheet({ open, onOpenChange }: AddSheetProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [manual, setManual] = useState(false);

  const close = () => {
    onOpenChange(false);
    setManual(false);
  };
  // Closed from outside (e.g. "Speak it" took over): next time starts at the menu again.
  if (!open && manual) setManual(false);

  const ways: Option[] = loggingOrder(user?.preferences?.logging).map((way) => {
    const { to, ...rest } = LOG_WAYS[way];
    return { ...rest, onSelect: () => { if (to) { close(); navigate(to); } else setManual(true); } };
  });
  // Speaking sits right after whichever way comes first; friends go last.
  const speak: Option = { icon: Mic, label: 'Speak it', hint: 'Say it, check it, done', onSelect: () => { close(); window.dispatchEvent(new Event(SPEAK_EVENT)); } };
  const splitBill: Option = { icon: Users, label: 'Split a bill', hint: 'Share it with friends', onSelect: () => { close(); navigate('/friends?split=new'); } };
  const iou: Option = { icon: HandCoins, label: 'Lent or borrowed', hint: 'Write down an IOU', onSelect: () => { close(); navigate('/friends?iou=new'); } };
  const options = [ways[0], speak, ...ways.slice(1), splitBill, iou];

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => (o ? onOpenChange(true) : close())}
      title={manual ? 'Add a transaction' : 'What happened?'}
      description={manual ? undefined : 'Pick the fastest way. We do the typing where we can.'}
    >
      {manual ? (
        <TransactionForm
          presetType="expense"
          onSuccess={() => {
            dataChanged();
            close();
          }}
        />
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {options.map(({ icon: Icon, label, hint, onSelect }) => (
            <button
              key={label}
              type="button"
              onClick={onSelect}
              className="flex flex-col items-start gap-3 rounded-lg border border-border bg-surface-2 p-3.5 text-left outline-none transition-colors duration-(--dur-fast) ease-vireo hover:border-border-strong hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-md bg-brand-tint text-brand-soft">
                <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold text-text">{label}</span>
                <span className="text-caption text-text-3">{hint}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}
