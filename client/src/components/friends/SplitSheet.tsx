// Split a bill: five ways, with a live preview of who owes what.
import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Sheet } from '@/components/ui/sheet';
import { Chip } from '@/components/ui/chip';
import { useAuth } from '@/context/AuthContext';
import api, { apiErrorMessage } from '@/lib/api';
import { parseAmount } from '@/lib/amount';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Category } from '@/types';
import { dataChanged } from '@/lib/events';
import { useLoad, type Contact, type Expense, type Group, type GroupSummary, type Person } from './api';
import { splitAmount, type SplitMethod } from './shared';
import { GuestAdder, PeopleChips } from './PeoplePicker';
import { Loading, selectClass } from './parts';

export interface SplitPreset {
  groupId?: string;
  withParty?: string;
  txId?: string;
  billId?: string;
  expense?: Expense;
}

interface Source {
  id: string;
  amount: number;
  categoryId: string;
  date: string;
  description: string;
}

interface ItemDraft {
  key: number;
  name: string;
  amount: string;
  parties: string[];
}

const METHODS: { value: SplitMethod; label: string }[] = [
  { value: 'equal', label: 'Equal' },
  { value: 'exact', label: 'Amounts' },
  { value: 'percent', label: '%' },
  { value: 'shares', label: 'Shares' },
  { value: 'items', label: 'Items' },
];

const today = () => new Date().toLocaleDateString('en-CA');

interface FormProps {
  preset: SplitPreset;
  categories: Category[];
  contacts: Contact[];
  groups: GroupSummary[];
  source: Source | null;
  onDone: (expenseId: string) => void;
}

function SplitForm({ preset, categories, contacts, groups, source, onDone }: FormProps) {
  const { user } = useAuth();
  const me = user!.id;
  const edit = preset.expense;
  const spending = categories.filter((c) => c.type === 'expense' && c.name !== 'Friends');

  const [groupId, setGroupId] = useState(edit?.group?.id ?? preset.groupId ?? '');
  const group = useLoad<Group>(groupId ? `/social/groups/${groupId}` : null);
  const bill = group.data?.bills.find((b) => b.id === preset.billId);

  const [amount, setAmount] = useState(String(edit?.amount ?? source?.amount ?? ''));
  const [description, setDescription] = useState(edit?.description ?? source?.description.slice(0, 80) ?? '');
  const [categoryId, setCategoryId] = useState(edit?.category?.id ?? source?.categoryId ?? '');
  const [date, setDate] = useState(edit?.date ?? source?.date ?? today());
  const [payer, setPayer] = useState(edit?.payer.party ?? me);
  const [picked, setPicked] = useState<string[] | null>(edit ? edit.shares.map((s) => s.party) : preset.withParty ? [me, preset.withParty] : null);
  const [method, setMethod] = useState<SplitMethod>(edit?.method ?? 'equal');
  // Editing a percentage or share split starts from its amounts, which are always right.
  const [values, setValues] = useState<Record<string, string>>(() => {
    if (!edit) return {};
    const smallest = Math.min(...edit.shares.map((s) => s.amount).filter((n) => n > 0));
    const start = (share: number) => (edit.method === 'percent' ? (share / edit.amount) * 100 : edit.method === 'shares' ? share / smallest : share);
    return Object.fromEntries(edit.shares.map((s) => [s.party, String(Math.round(start(s.amount) * 100) / 100)]));
  });
  const [items, setItems] = useState<ItemDraft[]>(() => (edit?.items ?? []).map((i, key) => ({ key, name: i.name, amount: String(i.amount), parties: i.parties })));
  const [note, setNote] = useState(edit?.note ?? '');
  const [added, setAdded] = useState<Person[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const meAsPerson: Person = { party: me, name: 'You', handle: null, isGuest: false, isBot: false };
  const everyone: Person[] = groupId
    ? [...(group.data?.members ?? [])]
    : [meAsPerson, ...contacts, ...added.filter((a) => !contacts.some((c) => c.party === a.party))];
  // Editing keeps people who are on the split even if they have since left.
  for (const s of edit?.shares ?? []) if (!everyone.some((p) => p.party === s.party)) everyone.push(s);
  const nameOf = (party: string) => (party === me ? 'You' : (everyone.find((p) => p.party === party)?.name ?? 'Someone'));

  // In a group, everyone is in by default.
  const parties = (picked ?? (groupId ? everyone.map((p) => p.party) : [me])).filter((p) => everyone.some((e) => e.party === p));
  const toggle = (party: string) => setPicked(parties.includes(party) ? parties.filter((p) => p !== party) : [...parties, party]);

  const shownDescription = description || bill?.name || '';
  const shownCategory = categoryId || bill?.categoryId || spending.find((c) => c.name === 'Eating Out')?.id || spending[0]?.id || '';
  const total = parseAmount(amount);
  const numbers = Object.fromEntries(parties.map((p) => [p, parseAmount(values[p] ?? '') || 0]));
  if (method === 'shares') for (const p of parties) if (!(p in values)) numbers[p] = 1;
  const itemList = items.map((i) => ({ name: i.name.trim() || 'Item', amount: parseAmount(i.amount) || 0, parties: i.parties.filter((p) => parties.includes(p)) })).filter((i) => i.amount > 0);

  let shares: Record<string, number> | null = null;
  let problem: string | null = null;
  if (total > 0 && parties.length) {
    try {
      shares = splitAmount({ method, total, parties, payer, values: numbers, items: itemList });
    } catch (err) {
      problem = (err as Error).message;
    }
  }
  const assigned = parties.reduce((s, p) => s + numbers[p], 0);
  const itemsTotal = itemList.reduce((s, i) => s + i.amount, 0);
  const otherCurrency = contacts.find((c) => parties.includes(c.party) && c.currency && c.currency !== user!.currency);
  const others = parties.filter((p) => p !== payer);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!(total > 0)) return setError('How much was it?');
    if (!shownDescription.trim()) return setError('What was it for?');
    if (!parties.some((p) => p !== me) && payer === me) return setError('Pick at least one other person.');
    if (problem) return setError(problem);
    setSaving(true);
    setError(null);
    const payload = {
      payer,
      amount: total,
      description: shownDescription.trim(),
      categoryId: shownCategory,
      date,
      groupId: groupId || null,
      method,
      parties,
      ...((method === 'exact' || method === 'percent' || method === 'shares') && { values: numbers }),
      ...(method === 'items' && { items: itemList }),
      note: note.trim() || null,
      sourceTxId: source?.id ?? null,
      billId: bill?.id ?? null,
    };
    try {
      const { data } = edit ? await api.put<{ id: string }>(`/social/expenses/${edit.id}`, payload) : await api.post<{ id: string }>('/social/expenses', payload);
      dataChanged();
      onDone(data.id);
    } catch (err) {
      setError(apiErrorMessage(err));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="grid grid-cols-[1fr_1.4fr] gap-3">
        <Field label={`Amount (${user!.currency})`} htmlFor="split-amount">
          <Input id="split-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="tabular h-13 text-xl font-semibold" />
        </Field>
        <Field label="What for" htmlFor="split-what">
          <Input id="split-what" value={shownDescription} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Pizza night" maxLength={80} className="h-13" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Category" htmlFor="split-category">
          <select id="split-category" className={selectClass} value={shownCategory} onChange={(e) => setCategoryId(e.target.value)}>
            {spending.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date" htmlFor="split-date">
          <Input id="split-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>

      {groups.length > 0 && !edit && (
        <Field label="Group" htmlFor="split-group">
          <select
            id="split-group"
            className={selectClass}
            value={groupId}
            onChange={(e) => {
              setGroupId(e.target.value);
              setPicked(null);
              setPayer(me);
            }}
          >
            <option value="">No group, just people</option>
            {groups
              .filter((g) => !g.closed)
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.emoji} {g.name}
                </option>
              ))}
          </select>
        </Field>
      )}

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-1.5 text-caption font-medium text-text-2">With</legend>
        {groupId && !group.data ? <Loading error={group.error} retry={group.reload} /> : <PeopleChips people={everyone} selected={parties} onToggle={toggle} me={me} />}
        {!groupId && (
          <GuestAdder
            onAdded={(g) => {
              setAdded((list) => [...list, g]);
              setPicked([...parties, g.party]);
            }}
          />
        )}
        {!groupId && contacts.length === 0 && added.length === 0 && <p className="text-caption text-text-3">No friends yet. Add a guest here, or add friends from the Friends tab.</p>}
      </fieldset>

      <Field label="Who paid" htmlFor="split-payer" hint={source ? 'Split from your own payment, so that’s you.' : undefined}>
        <select id="split-payer" className={selectClass} value={payer} disabled={!!source || edit?.fromTransaction} onChange={(e) => setPayer(e.target.value)}>
          {everyone
            .filter((p) => p.party === me || parties.includes(p.party) || p.party === payer)
            .map((p) => (
              <option key={p.party} value={p.party}>
                {nameOf(p.party)}
              </option>
            ))}
        </select>
      </Field>

      <div className="flex flex-col gap-2">
        <p className="text-caption font-medium text-text-2">How to split</p>
        <Segmented label="How to split" block size="sm" value={method} onChange={setMethod} options={METHODS} />
      </div>

      {method === 'items' && (
        <div className="flex flex-col gap-3">
          {items.map((item, i) => {
            const patch = (p: Partial<ItemDraft>) => setItems(items.map((x) => (x.key === item.key ? { ...x, ...p } : x)));
            return (
              <div key={item.key} className="flex flex-col gap-2 rounded-lg border border-border bg-surface-2 p-3">
                <div className="flex gap-2">
                  <Input aria-label={`Item ${i + 1}`} value={item.name} placeholder="Item" maxLength={60} onChange={(e) => patch({ name: e.target.value })} />
                  <Input aria-label={`Price of item ${i + 1}`} inputMode="decimal" value={item.amount} placeholder="0.00" className="tabular max-w-24" onChange={(e) => patch({ amount: e.target.value })} />
                  <Button type="button" variant="ghost" size="icon" aria-label={`Remove item ${i + 1}`} onClick={() => setItems(items.filter((x) => x.key !== item.key))}>
                    <Trash2 />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Who had item ${i + 1}`}>
                  {parties.map((p) => (
                    <Chip key={p} selected={item.parties.includes(p)} onClick={() => patch({ parties: item.parties.includes(p) ? item.parties.filter((x) => x !== p) : [...item.parties, p] })}>
                      {nameOf(p)}
                    </Chip>
                  ))}
                </div>
              </div>
            );
          })}
          <Button type="button" variant="secondary" size="sm" className="h-11 self-start" onClick={() => setItems([...items, { key: Date.now(), name: '', amount: '', parties: [] }])}>
            <Plus /> Add item
          </Button>
          <p className="text-caption text-text-3">
            Items add up to <span className="tabular">{formatMoney(itemsTotal)}</span>. Tax, tip or a discount (the difference) is spread in proportion.
          </p>
        </div>
      )}

      {/* The preview doubles as the inputs for amounts, percentages and shares. */}
      {parties.length > 0 && (
        <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface-2 p-3" aria-live="polite">
          {parties.map((p) => (
            <div key={p} className="flex min-h-11 items-center gap-3 text-sm">
              <span className="min-w-0 flex-1 truncate text-text">{nameOf(p)}</span>
              {(method === 'exact' || method === 'percent' || method === 'shares') && (
                <Input
                  aria-label={`${method === 'exact' ? 'Amount' : method === 'percent' ? 'Percentage' : 'Shares'} for ${nameOf(p)}`}
                  inputMode="decimal"
                  value={values[p] ?? (method === 'shares' ? '1' : '')}
                  placeholder="0"
                  onChange={(e) => setValues({ ...values, [p]: e.target.value })}
                  className="tabular max-w-24 text-right"
                />
              )}
              <span className="tabular w-24 shrink-0 text-right font-semibold text-text">{shares ? formatMoney(shares[p]) : '—'}</span>
            </div>
          ))}
          {method === 'exact' && total > 0 && <p className={cn('text-caption', Math.abs(total - assigned) < 0.005 ? 'text-positive' : 'text-caution')}>{Math.abs(total - assigned) < 0.005 ? 'Adds up perfectly.' : total > assigned ? `${formatMoney(total - assigned)} left to assign` : `${formatMoney(assigned - total)} too much`}</p>}
          {method === 'percent' && <p className={cn('text-caption', Math.abs(100 - assigned) < 0.01 ? 'text-positive' : 'text-caution')}>{Math.round(assigned * 100) / 100}% of 100%</p>}
          {shares && others.length > 0 && <p className="border-t border-border pt-2 text-caption text-text-3">{payer === me ? `You paid. ${others.length === 1 ? `${nameOf(others[0])} owes` : 'The others owe'} you their part.` : `${nameOf(payer)} paid, so everyone else owes them.`} Odd cents go to whoever paid.</p>}
        </div>
      )}

      <Field label="Note (optional)" htmlFor="split-note">
        <Input id="split-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
      </Field>

      {otherCurrency && <p className="text-sm text-caution">{otherCurrency.name} uses {otherCurrency.currency}. Splits across currencies aren’t supported yet.</p>}
      {(error ?? (total > 0 ? problem : null)) && (
        <p role="alert" className="text-sm text-negative">
          {error ?? problem}
        </p>
      )}
      <Button type="submit" size="lg" block loading={saving}>
        {edit ? 'Save changes' : 'Split it'}
      </Button>
    </form>
  );
}

function SplitBody({ preset, onDone }: { preset: SplitPreset; onDone: (id: string) => void }) {
  const categories = useLoad<Category[]>('/finance/categories');
  const contacts = useLoad<Contact[]>('/social/contacts');
  const groups = useLoad<GroupSummary[]>('/social/groups');
  const source = useLoad<Source>(preset.txId ? `/social/split-source/${preset.txId}` : null);
  const failed = [categories, contacts, groups, source].find((x) => x.error && !x.data);
  if (failed) return <Loading error={failed.error} retry={failed.reload} />;
  if (!categories.data || !contacts.data || !groups.data || (preset.txId && !source.data)) return <Loading error={null} retry={() => undefined} />;
  return <SplitForm preset={preset} categories={categories.data} contacts={contacts.data} groups={groups.data} source={source.data} onDone={onDone} />;
}

export function SplitSheet({ preset, onClose, onDone }: { preset: SplitPreset | null; onClose: () => void; onDone: (expenseId: string) => void }) {
  return (
    <Sheet open={!!preset} onOpenChange={(o) => !o && onClose()} title={preset?.expense ? 'Edit split' : 'Split a bill'}>
      {preset && <SplitBody preset={preset} onDone={onDone} />}
    </Sheet>
  );
}
