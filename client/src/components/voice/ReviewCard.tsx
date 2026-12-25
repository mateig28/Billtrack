import { Plus, Trash2, X } from 'lucide-react';
import { SwitchRow } from '@/components/activity/Switch';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { parseAmount } from '@/lib/amount';
import { currencySymbol, formatMoney } from '@/lib/format';
import { categoryType, fallbackCategory, newKey, type Draft, type PersonPick, type VoiceCategory, type VoicePerson } from './types';

const selectClass =
  'h-11 w-full min-w-0 rounded-md border border-border bg-surface-2 px-3 text-base text-text outline-none hover:border-border-strong focus-visible:border-brand-soft';

const NEW = 'new:';

function PersonSelect({ person, people, label, onChange }: { person: PersonPick; people: VoicePerson[]; label: string; onChange: (p: PersonPick) => void }) {
  const likely = people.filter((p) => person.candidates.includes(p.party));
  const rest = people.filter((p) => !person.candidates.includes(p.party));
  const option = (p: VoicePerson) => (
    <option key={p.party} value={p.party}>
      {p.name}
      {p.isGuest ? ' (guest)' : p.handle ? ` (@${p.handle})` : ''}
    </option>
  );
  const group = (title: string, list: VoicePerson[]) => list.length > 0 && <optgroup label={title}>{list.map(option)}</optgroup>;
  const typed = person.value.startsWith(NEW) ? person.value.slice(NEW.length) : '';
  const offerSaid = person.said && !person.typing;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <select
        aria-label={label}
        className={selectClass}
        value={person.typing ? 'someone-new' : person.value}
        onChange={(e) =>
          onChange(e.target.value === 'someone-new' ? { ...person, value: NEW, typing: true } : { ...person, value: e.target.value, typing: false })
        }
      >
        <option value="" disabled>
          {person.said ? `Who’s “${person.said}”?` : 'Pick a person'}
        </option>
        {group('Did you mean', likely)}
        {group('Friends', rest.filter((p) => !p.isGuest))}
        {group('Guests', rest.filter((p) => p.isGuest))}
        {offerSaid && <option value={`${NEW}${person.said}`}>Add “{person.said}” as a guest</option>}
        <option value="someone-new">Someone new…</option>
      </select>
      {person.typing && (
        <Input aria-label="Their name" placeholder="Their name" maxLength={40} autoFocus value={typed} onChange={(e) => onChange({ ...person, value: NEW + e.target.value })} />
      )}
    </div>
  );
}

interface Props {
  draft: Draft;
  number: number;
  people: VoicePerson[];
  categories: VoiceCategory[];
  today: string;
  onChange: (draft: Draft) => void;
  onRemove: () => void;
}

/** One money move, everything editable. */
export function ReviewCard({ draft, number, people, categories, today, onChange, onRemove }: Props) {
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch, error: undefined });
  const id = `voice-${draft.key}`;
  const options = categories.filter((c) => c.type === categoryType(draft.kind));
  const setPerson = (next: PersonPick) => set({ people: draft.people.map((p) => (p.key === next.key ? next : p)) });
  const blank = (): PersonPick => ({ key: newKey(), said: '', value: '', candidates: [] });

  const changeKind = (kind: Draft['kind']) => {
    const sameType = categoryType(kind) === categoryType(draft.kind) && draft.categoryId;
    set({
      kind,
      categoryId: sameType ? draft.categoryId : fallbackCategory(categories, kind),
      people: (kind === 'split' || kind === 'iou') && !draft.people.length ? [blank()] : draft.people,
    });
  };

  const amount = parseAmount(draft.amount);
  const payerIsMe = !draft.people.some((p) => p.key === draft.payer);
  const heads = draft.people.length + (!payerIsMe || draft.includeMe ? 1 : 0);
  const nameOf = (p: PersonPick) => (p.value.startsWith(NEW) ? p.value.slice(NEW.length) : people.find((x) => x.party === p.value)?.name) || p.said || 'Them';

  return (
    <section aria-label={`Item ${number}`} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3">
      <div className="flex items-center gap-2">
        <Segmented
          label="What kind"
          size="sm"
          block
          value={draft.kind}
          onChange={changeKind}
          options={[
            { value: 'expense', label: 'Spent' },
            { value: 'income', label: 'Got' },
            { value: 'split', label: 'Split' },
            { value: 'iou', label: 'IOU' },
          ]}
        />
        <Button type="button" variant="ghost" size="icon" aria-label={`Remove item ${number}`} onClick={onRemove}>
          <Trash2 strokeWidth={1.75} />
        </Button>
      </div>

      <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-2">
        <Field label={`Amount (${currencySymbol()})`} htmlFor={`${id}-amount`}>
          <Input id={`${id}-amount`} inputMode="decimal" autoComplete="off" className="tabular" value={draft.amount} onChange={(e) => set({ amount: e.target.value.replace(/[^\d.,]/g, '') })} />
        </Field>
        <Field label="What for" htmlFor={`${id}-what`}>
          <Input id={`${id}-what`} autoComplete="off" maxLength={80} value={draft.description} onChange={(e) => set({ description: e.target.value })} />
        </Field>
      </div>

      {draft.kind === 'iou' && (
        <>
          <Segmented
            label="Who owes"
            block
            value={draft.direction}
            onChange={(direction) => set({ direction })}
            options={[
              { value: 'owes_me', label: 'They owe me' },
              { value: 'i_owe', label: 'I owe them' },
            ]}
          />
          {draft.people[0] && <PersonSelect person={draft.people[0]} people={people} label="Who" onChange={setPerson} />}
        </>
      )}

      {draft.kind === 'split' && (
        <div className="flex flex-col gap-2">
          <span className="text-caption font-medium text-text-2">Split with</span>
          {draft.people.map((p, i) => (
            <div key={p.key} className="flex items-start gap-1">
              <PersonSelect person={p} people={people} label={`Person ${i + 1}`} onChange={setPerson} />
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${nameOf(p)}`} onClick={() => set({ people: draft.people.filter((x) => x.key !== p.key), payer: draft.payer === p.key ? 'me' : draft.payer })}>
                <X strokeWidth={1.75} />
              </Button>
            </div>
          ))}
          <Button type="button" variant="ghost" size="sm" className="h-11 self-start" onClick={() => set({ people: [...draft.people, blank()] })}>
            <Plus /> Add a person
          </Button>
          <Field label="Who paid" htmlFor={`${id}-payer`}>
            <select id={`${id}-payer`} className={selectClass} value={String(draft.payer)} onChange={(e) => set({ payer: e.target.value === 'me' ? 'me' : Number(e.target.value) })}>
              <option value="me">Me</option>
              {draft.people.map((p) => (
                <option key={p.key} value={p.key}>
                  {nameOf(p)}
                </option>
              ))}
            </select>
          </Field>
          {payerIsMe && <SwitchRow label="I’m in on it too" checked={draft.includeMe} onChange={(includeMe) => set({ includeMe })} />}
          {amount > 0 && heads > 1 && (
            <p className="tabular text-caption text-text-2">
              Split {heads} ways · about {formatMoney(amount / heads)} each
            </p>
          )}
        </div>
      )}

      {draft.kind !== 'iou' && (
        <Field label="Category" htmlFor={`${id}-category`}>
          <select id={`${id}-category`} className={selectClass} value={draft.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
            <option value="" disabled>
              Pick one
            </option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      )}

      <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
        <Field label="Date" htmlFor={`${id}-date`} hint={draft.date > today ? 'Saved as planned.' : undefined}>
          <Input id={`${id}-date`} type="date" value={draft.date} onChange={(e) => e.target.value && set({ date: e.target.value })} />
        </Field>
        {draft.kind === 'iou' && (
          <Field label="Pay back by" htmlFor={`${id}-due`}>
            <Input id={`${id}-due`} type="date" value={draft.dueDate} onChange={(e) => set({ dueDate: e.target.value })} />
          </Field>
        )}
        {(draft.kind === 'expense' || draft.kind === 'income') && (
          <div className="flex flex-col gap-1.5">
            <span className="text-caption font-medium text-text-2">Paid with</span>
            <Segmented
              label="Paid with"
              block
              value={draft.paymentMethod}
              onChange={(paymentMethod) => set({ paymentMethod })}
              options={[
                { value: 'card', label: 'Card' },
                { value: 'cash', label: 'Cash' },
              ]}
            />
          </div>
        )}
      </div>

      {draft.kind === 'iou' && (
        <SwitchRow label="Money changed hands just now" hint="Turn on for a fresh loan. It moves your balance." checked={draft.moneyMoved} onChange={(moneyMoved) => set({ moneyMoved })} />
      )}

      {draft.error && (
        <p role="alert" className="text-caption text-negative">
          {draft.error}
        </p>
      )}
    </section>
  );
}
