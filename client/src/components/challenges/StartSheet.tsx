import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Field, Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet } from '@/components/ui/sheet';
import api, { apiErrorMessage } from '@/lib/api';
import { currencySymbol } from '@/lib/format';
import type { CatalogEntry, FriendOption, StartConfig } from './types';

export interface StartChoice {
  entry: CatalogEntry;
  config?: StartConfig;
}

interface Props {
  choice: StartChoice | null;
  friends: FriendOption[];
  /** Friend to invite, when we came from their profile. */
  preselected: string | null;
  onClose: () => void;
  onStarted: () => void;
}

const LABELS = { cap: 'Spending cap', target: 'Amount to save', limit: 'Café visits allowed', custom: 'Spending cap' } as const;

export function StartSheet({ choice, friends, preselected, onClose, onStarted }: Props) {
  const [days, setDays] = useState('7');
  const [value, setValue] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [categories, setCategories] = useState<{ id: string; name: string; type: string }[]>([]);
  const [invited, setInvited] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const entry = choice?.entry;
  const input = entry?.input;

  useEffect(() => {
    if (!choice) return;
    const config = { ...choice.entry.defaults, ...choice.config };
    setDays(String(choice.entry.durations[0]));
    setValue(String(config.cap ?? config.target ?? config.limit ?? ''));
    setInvited(preselected ? [preselected] : []);
    setCategoryId('');
    if (choice.entry.input === 'custom') {
      api
        .get<{ id: string; name: string; type: string }[]>('/finance/categories')
        .then(({ data }) => setCategories(data.filter((c) => c.type === 'expense' && c.name !== 'Friends')))
        .catch(() => toast.error('Couldn’t load your categories. Close and try again.'));
    }
  }, [choice, preselected]);

  const start = async () => {
    if (!entry) return;
    const number = value.trim() === '' ? undefined : Number(value.replace(',', '.'));
    if (input && (number === undefined || !Number.isFinite(number))) return toast.error('Enter a number first.');
    if (input === 'custom' && !categoryId) return toast.error('Pick a category first.');
    setBusy(true);
    try {
      await api.post('/challenges', {
        key: entry.key,
        days: Number(days),
        ...(input === 'custom' || input === 'cap' ? { cap: number } : input === 'target' ? { target: number } : input === 'limit' ? { limit: number } : {}),
        ...(input === 'custom' && { categoryId }),
        friendIds: invited,
      });
      toast.success(invited.length ? 'Challenge sent. May the best saver win.' : 'You’re on. Good luck!');
      onStarted();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Couldn’t start that one. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={!!choice} onOpenChange={(open) => !open && onClose()} title={entry?.title ?? 'Challenge'} description={entry?.blurb}>
      {entry && (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void start();
          }}
        >
          {input === 'custom' && (
            <Field label="Category">
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger aria-label="Category">
                  <SelectValue placeholder="Pick one" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
          {input && (
            <Field label={input === 'limit' ? LABELS.limit : `${LABELS[input]} (${currencySymbol()})`} htmlFor="ch-value">
              <Input id="ch-value" inputMode={input === 'limit' ? 'numeric' : 'decimal'} value={value} onChange={(e) => setValue(e.target.value)} />
            </Field>
          )}
          {input === 'custom' && (
            <Field label="How many days? (1–60)" htmlFor="ch-days">
              <Input id="ch-days" type="number" min={1} max={60} value={days} onChange={(e) => setDays(e.target.value)} />
            </Field>
          )}
          {entry.durations.length > 1 && (
            <Field label="How long?">
              <Segmented label="How long?" block value={days} onChange={setDays} options={entry.durations.map((d) => ({ value: String(d), label: `${d} days` }))} />
            </Field>
          )}
          <Field
            label="Bring a friend (optional)"
            hint={friends.length ? 'They only see names, progress and status. Never your money.' : 'Add friends in the Friends tab to challenge them.'}
          >
            {friends.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {friends.map((f) => (
                  <Chip key={f.id} selected={invited.includes(f.id)} onClick={() => setInvited((list) => (list.includes(f.id) ? list.filter((x) => x !== f.id) : [...list, f.id]))}>
                    {f.name}
                    {f.isBot && <span className="text-text-3">· test friend</span>}
                  </Chip>
                ))}
              </div>
            )}
          </Field>
          <Button type="submit" size="lg" block loading={busy}>
            Start challenge
          </Button>
        </form>
      )}
    </Sheet>
  );
}
