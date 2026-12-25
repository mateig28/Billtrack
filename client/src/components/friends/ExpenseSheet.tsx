// One split: who paid, each share, and accept / dispute / edit.
import { useState } from 'react';
import { Check, Pencil, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import { CategoryIcon } from '@/lib/categories';
import { formatDate, formatMoney } from '@/lib/format';
import { LIVE_MS, useAction, useLoad, type Expense } from './api';
import { ConfirmButton, Face, List, Loading, PersonTag, Row } from './parts';

const METHOD = { equal: 'equally', exact: 'by exact amounts', percent: 'by percentage', shares: 'by shares', items: 'by item' } as const;

function Body({ id, onEdit, onClose }: { id: string; onEdit: (e: Expense) => void; onClose: () => void }) {
  const { user } = useAuth();
  const { data: e, error, reload } = useLoad<Expense>(`/social/expenses/${id}`, LIVE_MS);
  const { busy, run } = useAction();
  const [disputing, setDisputing] = useState(false);
  const [note, setNote] = useState('');
  if (!e) return <Loading error={error} retry={reload} />;
  const me = user!.id;
  const name = (party: string, fallback: string) => (party === me ? 'You' : fallback);
  const respond = (accept: boolean) => run(accept ? 'accept' : 'dispute', () => api.post(`/social/expenses/${e.id}/respond`, { accept, note: note.trim() || undefined }), accept ? 'Accepted.' : 'Disputed. They’ll hear about it.');

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-1.5 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-brand-tint text-brand-soft">
          <CategoryIcon icon={e.category?.icon} />
        </span>
        <h2 className="text-base font-semibold text-text">{e.description}</h2>
        <p className="tabular text-4xl font-semibold text-text">{formatMoney(e.amount, e.currency)}</p>
        <p className="text-caption text-text-3">
          {name(e.payer.party, e.payer.name)} paid · split {METHOD[e.method]} · {formatDate(e.date, { day: 'numeric', month: 'short', year: 'numeric' })}
          {e.group && ` · ${e.group.emoji} ${e.group.name}`}
        </p>
        {e.note && <p className="text-sm text-text-2">“{e.note}”</p>}
      </div>

      <List>
        {e.shares.map((s) => (
          <Row
            key={s.party}
            lead={<Face person={s} size="sm" />}
            title={
              <>
                <span className="truncate">{name(s.party, s.name)}</span>
                <PersonTag person={s} />
              </>
            }
            sub={s.status === 'disputed' ? `“${s.disputeNote}”` : undefined}
            right={
              <span className="flex items-center gap-2">
                {s.status === 'disputed' ? <Badge tone="caution">Disputed</Badge> : s.status === 'pending' ? <Badge>Waiting</Badge> : null}
                <span className="tabular font-semibold text-text">{formatMoney(s.amount, e.currency)}</span>
              </span>
            }
          />
        ))}
      </List>

      {e.items && e.items.length > 0 && (
        <ul className="flex flex-col gap-1 text-caption text-text-3">
          {e.items.map((item, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span className="truncate">{item.name}</span>
              <span className="tabular">{formatMoney(item.amount, e.currency)}</span>
            </li>
          ))}
        </ul>
      )}

      {e.canRespond && e.myStatus !== 'accepted' && (
        <Button block size="lg" loading={busy === 'accept'} onClick={() => void respond(true)}>
          <Check /> Looks right
        </Button>
      )}
      {e.canRespond &&
        e.myStatus !== 'disputed' &&
        (disputing ? (
          <div className="flex gap-2">
            <Input autoFocus aria-label="What’s wrong" value={note} onChange={(ev) => setNote(ev.target.value)} maxLength={200} placeholder="What’s wrong with it?" />
            <Button variant="secondary" loading={busy === 'dispute'} onClick={() => void respond(false).then((ok) => ok && setDisputing(false))}>
              Send
            </Button>
          </div>
        ) : (
          <Button variant="ghost" onClick={() => setDisputing(true)}>
            Something’s off
          </Button>
        ))}

      {(e.canEdit || e.canDelete) && (
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1 shrink" onClick={() => onEdit(e)}>
            <Pencil /> Edit
          </Button>
          <ConfirmButton variant="danger" className="flex-1 shrink" confirm="Delete for everyone?" loading={busy === 'delete'} onConfirm={() => void run('delete', () => api.delete(`/social/expenses/${e.id}`), 'Split deleted.').then((ok) => ok && onClose())}>
            <Trash2 /> Delete
          </ConfirmButton>
        </div>
      )}
      {e.locked && <p className="text-center text-caption text-text-3">Money has been paid towards this, so it’s locked. Add a new split for any difference.</p>}
    </div>
  );
}

export function ExpenseSheet({ id, onClose, onEdit }: { id: string | null; onClose: () => void; onEdit: (e: Expense) => void }) {
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()} title="Split" hideTitle>
      {id && <Body key={id} id={id} onClose={onClose} onEdit={onEdit} />}
    </Sheet>
  );
}
