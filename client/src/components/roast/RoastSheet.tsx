import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Flame, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import api, { apiErrorMessage } from '@/lib/api';
import { formatMonth } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import { RoastCard } from './RoastCard';
import { MODE_LABELS, type Roast, type RoastMode } from './types';

/** This month and the five before it, newest first. */
function monthOptions(now = new Date()) {
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const month = d.getMonth() + 1;
    const year = d.getFullYear();
    return { value: `${year}-${String(month).padStart(2, '0')}`, label: formatMonth(month, year) };
  });
}

type State = { status: 'idle' } | { status: 'loading' } | { status: 'empty' } | { status: 'error'; message: string } | { status: 'ok'; roast: Roast };

interface RoastSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** "YYYY-MM" to start on; falls back to this month if it's older than the picker goes. */
  initialMonth?: string;
}

export function RoastSheet({ open, onOpenChange, initialMonth }: RoastSheetProps) {
  const { user } = useAuth();
  const months = useMemo(() => monthOptions(), []);
  const [mode, setMode] = useState<RoastMode>(user?.preferences?.tone === 'brutal' ? 'brutal' : 'gentle');
  const [month, setMonth] = useState(months[0].value);
  const [state, setState] = useState<State>({ status: 'idle' });
  const [saving, setSaving] = useState(false);
  const take = useRef(0);
  /** Ignores answers that arrive after the choices changed. */
  const request = useRef(0);
  const card = useRef<HTMLDivElement>(null);

  const reset = () => {
    request.current += 1;
    take.current = 0;
    setState({ status: 'idle' });
  };

  useEffect(() => {
    if (!open) return;
    setMonth(months.some((m) => m.value === initialMonth) ? initialMonth! : months[0].value);
    reset();
  }, [open, initialMonth, months]);

  const roast = async (nextTake = take.current) => {
    const id = ++request.current;
    take.current = nextTake;
    setState({ status: 'loading' });
    try {
      // The server may try a few AI models before giving up, so wait longer than usual.
      const { data } = await api.post<Roast & { empty?: boolean }>('/roast', { mode, month, take: nextTake }, { timeout: 35_000 });
      if (id === request.current) setState(data.empty ? { status: 'empty' } : { status: 'ok', roast: data });
    } catch (err) {
      if (id === request.current) setState({ status: 'error', message: apiErrorMessage(err, 'The roaster burnt out. Try again.') });
    }
  };

  const saveImage = async () => {
    if (!card.current) return;
    setSaving(true);
    try {
      const { toPng } = await import('html-to-image');
      const url = await toPng(card.current, { pixelRatio: 3 });
      const link = document.createElement('a');
      link.href = url;
      link.download = `vireo-roast-${month}.png`;
      link.click();
      toast.success('Image saved. Share responsibly.');
    } catch {
      toast.error('Couldn’t make the image. A screenshot works too.');
    } finally {
      setSaving(false);
    }
  };

  const monthLabel = months.find((m) => m.value === month)?.label ?? month;
  const previous = months[months.findIndex((m) => m.value === month) + 1];

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Roast my month" description="Your spending, read back to you. Numbers only, feelings optional.">
      <div className="flex flex-col gap-4">
        <Field label="Heat level">
          <Segmented
            label="Heat level"
            block
            value={mode}
            onChange={(v) => {
              setMode(v);
              reset();
            }}
            options={[
              { value: 'gentle', label: MODE_LABELS.gentle },
              { value: 'brutal', label: MODE_LABELS.brutal },
            ]}
          />
        </Field>
        <Field label="Month">
          <Select
            value={month}
            onValueChange={(v) => {
              setMonth(v);
              reset();
            }}
          >
            <SelectTrigger aria-label="Month">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {months.map((m) => (
                <SelectItem key={m.value} value={m.value}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <div aria-live="polite" className="flex flex-col gap-3">
          {state.status === 'idle' && (
            <Button block onClick={() => void roast(0)}>
              <Flame aria-hidden="true" /> Roast me
            </Button>
          )}

          {state.status === 'loading' && (
            <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-2 p-5" aria-busy="true">
              <p className="text-sm text-text-2">Reading your receipts. Raising an eyebrow…</p>
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-4/6" />
            </div>
          )}

          {state.status === 'empty' && (
            <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-border-strong p-4">
              <p className="text-sm text-text-2">Nothing spent in {monthLabel}. Can’t roast an empty plate.</p>
              {previous && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setMonth(previous.value);
                    reset();
                  }}
                >
                  Try {previous.label}
                </Button>
              )}
            </div>
          )}

          {state.status === 'error' && (
            <div className="flex flex-col items-start gap-3 rounded-lg bg-surface-2 p-4">
              <p className="text-sm text-text-2">{state.message}</p>
              <Button variant="secondary" size="sm" onClick={() => void roast()}>
                <RotateCw aria-hidden="true" /> Try again
              </Button>
            </div>
          )}

          {state.status === 'ok' && (
            <>
              {state.roast.source === 'template' && <p className="text-caption text-text-3">The AI is busy, so this one is homemade. Same numbers, hand-written punchlines.</p>}
              <RoastCard ref={card} roast={state.roast} mode={mode} monthLabel={monthLabel} />
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button className="sm:flex-1" loading={saving} onClick={() => void saveImage()}>
                  <Download aria-hidden="true" /> Save image
                </Button>
                <Button variant="secondary" className="sm:flex-1" onClick={() => void roast((take.current + 1) % 21)}>
                  <RotateCw aria-hidden="true" /> Roast me again
                </Button>
              </div>
            </>
          )}
        </div>

        <p className="text-center text-xs text-text-3">Just for fun. Not financial advice.</p>
      </div>
    </Sheet>
  );
}
