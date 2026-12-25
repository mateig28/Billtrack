import { useState, type FormEvent } from 'react';
import { ArrowRight, Plus, Receipt, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Sheet } from '@/components/ui/sheet';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import { parseAmount } from '@/lib/amount';
import { CategoryIcon } from '@/lib/categories';
import { formatDate, formatMoney } from '@/lib/format';
import type { Category } from '@/types';
import { LIVE_MS, useAction, useLoad, type Contact, type Group } from './api';
import { PeopleChips } from './PeoplePicker';
import { BackButton, ConfirmButton, Face, Label, List, Loading, Net, PersonTag, Row, selectClass } from './parts';
import type { SettlePreset } from './SettleSheet';

function BillForm({ group, onDone }: { group: Group; onDone: () => void }) {
  const { user } = useAuth();
  const categories = useLoad<Category[]>('/finance/categories');
  const spending = (categories.data ?? []).filter((c) => c.type === 'expense' && c.name !== 'Friends');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'fixed' | 'varies'>('fixed');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState('1');
  const [categoryId, setCategoryId] = useState('');
  const [payer, setPayer] = useState(user!.id);
  const [parties, setParties] = useState(group.members.map((m) => m.party));
  const { busy, run } = useAction();
  const category = categoryId || spending.find((c) => c.name === 'Rent & Bills')?.id || spending[0]?.id || '';
  const value = parseAmount(amount);
  const ready = name.trim() && parties.length && category && (kind === 'varies' || value > 0);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    void run(
      'bill',
      () => api.post(`/social/groups/${group.id}/bills`, { name: name.trim(), amount: kind === 'fixed' ? value : null, categoryId: category, dayOfMonth: Math.min(31, Math.max(1, Number(day) || 1)), payer, parties }),
      'Bill added. It repeats every month.',
    ).then((ok) => ok && onDone());
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label="Bill" htmlFor="bill-name">
        <Input id="bill-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Rent" />
      </Field>
      <Segmented
        label="Amount type"
        block
        value={kind}
        onChange={setKind}
        options={[
          { value: 'fixed', label: 'Same each month' },
          { value: 'varies', label: 'Changes' },
        ]}
      />
      {kind === 'fixed' ? (
        <Field label={`Amount (${user!.currency})`} htmlFor="bill-amount">
          <Input id="bill-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="tabular" />
        </Field>
      ) : (
        <p className="text-caption text-text-3">Whoever pays gets a reminder each month to type in the figure.</p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Day of month" htmlFor="bill-day">
          <Input id="bill-day" inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value.replace(/\D/g, '').slice(0, 2))} />
        </Field>
        <Field label="Category" htmlFor="bill-category">
          <select id="bill-category" className={selectClass} value={category} onChange={(e) => setCategoryId(e.target.value)}>
            {spending.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Who pays it" htmlFor="bill-payer">
        <select id="bill-payer" className={selectClass} value={payer} onChange={(e) => setPayer(e.target.value)}>
          {group.members.map((m) => (
            <option key={m.party} value={m.party}>
              {m.isMe ? 'You' : m.name}
            </option>
          ))}
        </select>
      </Field>
      <div className="flex flex-col gap-2">
        <p className="text-caption font-medium text-text-2">Split equally between</p>
        <PeopleChips people={group.members} selected={parties} me={user!.id} onToggle={(p) => setParties((l) => (l.includes(p) ? l.filter((x) => x !== p) : [...l, p]))} />
      </div>
      <Button type="submit" size="lg" block loading={busy === 'bill'} disabled={!ready}>
        Add bill
      </Button>
    </form>
  );
}

function ManageGroup({ group, onBack }: { group: Group; onBack: () => void }) {
  const { user } = useAuth();
  const contacts = useLoad<Contact[]>(group.isAdmin ? '/social/contacts' : null);
  const [name, setName] = useState(group.name);
  const [picked, setPicked] = useState<string[]>([]);
  const [writeOff, setWriteOff] = useState<string | null>(null);
  const { busy, run } = useAction();
  const addable = (contacts.data ?? []).filter((c) => !group.members.some((m) => m.party === c.party));
  const remove = (party: string, force = false) => run(party, () => api.delete(`/social/groups/${group.id}/members/${party}${force ? '?writeOff=1' : ''}`), 'Removed.');

  return (
    <div className="flex flex-col gap-4">
      {group.isAdmin && (
        <>
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) void run('rename', () => api.patch(`/social/groups/${group.id}`, { name: name.trim() }), 'Renamed.');
            }}
          >
            <Field label="Name" htmlFor="group-rename" className="flex-1">
              <Input id="group-rename" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
            </Field>
            <Button type="submit" variant="secondary" loading={busy === 'rename'} disabled={!name.trim() || name === group.name}>
              Save
            </Button>
          </form>
          <List>
            {group.members
              .filter((m) => !m.isMe)
              .map((m) => (
                <Row
                  key={m.party}
                  title={m.name}
                  right={
                    writeOff === m.party ? (
                      <Button size="sm" variant="danger" className="h-11" onClick={() => void remove(m.party, true)}>
                        Write off and remove
                      </Button>
                    ) : (
                      <Button size="sm" variant="ghost" className="h-11" loading={busy === m.party} onClick={() => (m.net ? setWriteOff(m.party) : void remove(m.party))}>
                        Remove
                      </Button>
                    )
                  }
                  sub={writeOff === m.party ? 'Their open balance would be forgiven.' : undefined}
                />
              ))}
          </List>
          {addable.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-caption font-medium text-text-2">Add people</p>
              <PeopleChips people={addable} selected={picked} me="" onToggle={(p) => setPicked((l) => (l.includes(p) ? l.filter((x) => x !== p) : [...l, p]))} />
              <Button variant="secondary" loading={busy === 'add'} disabled={!picked.length} onClick={() => void run('add', () => api.post(`/social/groups/${group.id}/members`, { parties: picked }), 'Added.').then((ok) => ok && setPicked([]))}>
                Add to group
              </Button>
            </div>
          )}
        </>
      )}
      <ConfirmButton variant="secondary" confirm="Leave this group?" onConfirm={() => void run('leave', () => api.delete(`/social/groups/${group.id}/members/${user!.id}`), 'You left.').then((ok) => ok && onBack())}>
        Leave group
      </ConfirmButton>
      {group.isAdmin && !group.closed && (
        <ConfirmButton variant="danger" confirm="Close it for everyone?" onConfirm={() => void run('close', () => api.delete(`/social/groups/${group.id}`), 'Group closed.').then((ok) => ok && onBack())}>
          Close group
        </ConfirmButton>
      )}
    </div>
  );
}

/** Simple horizontal bars: enough to see where the group's money goes. */
function Bars({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((r) => (
        <li key={r.label} className="flex flex-col gap-1">
          <span className="flex justify-between gap-3 text-caption text-text-2">
            <span>{r.label}</span>
            <span className="tabular text-text">{formatMoney(r.value)}</span>
          </span>
          <span className="h-1.5 overflow-hidden rounded-full bg-surface-3">
            <span className="block h-full rounded-full bg-brand-soft" style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

interface Props {
  id: string;
  onBack: () => void;
  onSplit: (groupId: string) => void;
  onSettle: (preset: SettlePreset) => void;
  onExpense: (id: string) => void;
}

export function GroupView({ id, onBack, onSplit, onSettle, onExpense }: Props) {
  const { user } = useAuth();
  const { data: group, error, reload } = useLoad<Group>(`/social/groups/${id}`, LIVE_MS);
  const [sheet, setSheet] = useState<'bill' | 'manage' | null>(null);
  const [showAll, setShowAll] = useState(false);
  const { run } = useAction();
  if (!group)
    return (
      <div className="flex flex-col gap-4">
        <BackButton onClick={onBack} />
        <Loading error={error} retry={reload} />
      </div>
    );
  const me = user!.id;
  const mine = group.members.find((m) => m.isMe)?.net ?? 0;
  const month = (ym: string) => formatDate(`${ym}-01`, { month: 'short', year: '2-digit' });

  return (
    <div className="flex flex-col gap-5">
      <BackButton onClick={onBack} label="Groups" />
      <div className="flex items-center gap-3">
        <span className="grid size-14 place-items-center rounded-full bg-surface-3 text-3xl">{group.emoji}</span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display-tight truncate text-2xl text-text">{group.name}</h2>
          <Net net={mine} stacked={false} group />
        </div>
        <Button variant="ghost" size="icon" aria-label="Group settings" onClick={() => setSheet('manage')}>
          <Settings2 />
        </Button>
      </div>
      {!group.closed && (
        <Button size="lg" onClick={() => onSplit(group.id)}>
          <Receipt /> Split a bill
        </Button>
      )}

      <section className="flex flex-col gap-2">
        <Label>Simplest way to settle</Label>
        {group.transfers.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface px-3.5 py-3 text-sm text-text-2">Everyone’s square. Suspiciously grown-up of you.</p>
        ) : (
          <List>
            {group.transfers.map((t) => {
              const involved = t.from.party === me || t.to.party === me;
              const who = (p: typeof t.from) => (p.party === me ? 'You' : p.name);
              return (
                <li key={`${t.from.party}:${t.to.party}`} className="flex min-h-14 flex-wrap items-center gap-2 px-3.5 py-2">
                  <span className="flex min-w-0 flex-1 items-center gap-2 text-sm text-text">
                    <span className="truncate">{who(t.from)}</span>
                    <ArrowRight className="size-4 shrink-0 text-text-3" aria-label="pays" />
                    <span className="truncate">{who(t.to)}</span>
                  </span>
                  <span className="tabular text-sm font-semibold text-text">{formatMoney(t.amount)}</span>
                  {involved && (
                    <Button size="sm" variant="secondary" className="h-11" onClick={() => onSettle({ person: t.from.party === me ? t.to : t.from, net: t.from.party === me ? -t.amount : t.amount, groupId: group.id })}>
                      Settle
                    </Button>
                  )}
                </li>
              );
            })}
          </List>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <Label>Members</Label>
        <List>
          {group.members.map((m) => (
            <Row
              key={m.party}
              lead={<Face person={m} size="sm" />}
              title={
                <>
                  <span className="truncate">{m.isMe ? 'You' : m.name}</span>
                  <PersonTag person={m} />
                </>
              }
              right={<span className={m.net > 0 ? 'tabular text-positive' : m.net < 0 ? 'tabular text-caution' : 'text-caption text-text-3'}>{m.net ? formatMoney(m.net, undefined, { signed: true }) : 'square'}</span>}
            />
          ))}
        </List>
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <Label>Repeating bills</Label>
          {!group.closed && (
            <Button variant="ghost" size="sm" className="h-11" onClick={() => setSheet('bill')}>
              <Plus /> Add
            </Button>
          )}
        </div>
        {group.bills.length === 0 ? (
          <p className="text-caption text-text-3">Rent or internet every month? Add it once and it splits itself.</p>
        ) : (
          <List>
            {group.bills.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-2 px-3.5 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-text">
                    {b.name} · <span className="tabular">{b.amount ? formatMoney(b.amount) : 'varies'}</span>
                  </span>
                  <span className="block truncate text-caption text-text-3">
                    {b.payer.party === me ? 'You pay' : `${b.payer.name} pays`} · {b.active ? `next ${formatDate(b.nextDate, { day: 'numeric', month: 'short' })}` : 'paused'}
                  </span>
                </span>
                {b.canEdit && (
                  <span className="flex gap-1">
                    <Button size="sm" variant="ghost" className="h-11" onClick={() => void run(b.id, () => api.patch(`/social/bills/${b.id}`, { active: !b.active }))}>
                      {b.active ? 'Pause' : 'Resume'}
                    </Button>
                    <ConfirmButton size="sm" variant="ghost" className="h-11 text-negative" confirm="Sure?" onConfirm={() => void run(b.id, () => api.delete(`/social/bills/${b.id}`), 'Bill removed.')}>
                      Remove
                    </ConfirmButton>
                  </span>
                )}
              </li>
            ))}
          </List>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <Label>Expenses</Label>
        {group.expenses.length === 0 ? (
          <p className="text-caption text-text-3">Nothing yet. The first split is the hardest.</p>
        ) : (
          <List>
            {group.expenses.slice(0, showAll ? undefined : 8).map((e) => (
              <Row
                key={e.id}
                lead={
                  <span className="grid size-10 place-items-center rounded-full bg-surface-3 text-text-2">
                    <CategoryIcon icon={e.category?.icon} size={18} />
                  </span>
                }
                title={<span className="truncate">{e.description}</span>}
                sub={`${e.payer.party === me ? 'You' : e.payer.name} paid ${formatMoney(e.amount, e.currency)} · ${formatDate(e.date, { day: 'numeric', month: 'short' })}`}
                right={
                  <span className="flex flex-col items-end">
                    <span className="text-caption text-text-3">your share</span>
                    <span className="tabular text-text">{formatMoney(e.myShare, e.currency)}</span>
                  </span>
                }
                onClick={() => onExpense(e.id)}
              />
            ))}
          </List>
        )}
        {!showAll && group.expenses.length > 8 && (
          <Button variant="ghost" onClick={() => setShowAll(true)}>
            Show more
          </Button>
        )}
      </section>

      {group.stats.count > 0 && (
        <Card>
          <CardTitle>Group stats</CardTitle>
          <p className="text-sm text-text-2">
            <span className="tabular font-semibold text-text">{formatMoney(group.stats.total)}</span> spent together across {group.stats.count} {group.stats.count === 1 ? 'split' : 'splits'}. Your part:{' '}
            <span className="tabular font-semibold text-text">{formatMoney(group.stats.mine)}</span>.
          </p>
          <p className="label-caps">By category</p>
          <Bars rows={group.stats.byCategory.slice(0, 5).map((c) => ({ label: c.name, value: c.total }))} />
          <p className="label-caps">By month</p>
          <Bars rows={group.stats.byMonth.map((m) => ({ label: month(m.month), value: m.total }))} />
        </Card>
      )}

      <Sheet open={sheet === 'bill'} onOpenChange={(o) => !o && setSheet(null)} title="Repeating bill">
        {sheet === 'bill' && <BillForm group={group} onDone={() => setSheet(null)} />}
      </Sheet>
      <Sheet open={sheet === 'manage'} onOpenChange={(o) => !o && setSheet(null)} title="Group settings">
        {sheet === 'manage' && <ManageGroup group={group} onBack={onBack} />}
      </Sheet>
    </div>
  );
}
