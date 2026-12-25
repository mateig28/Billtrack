import { useState } from 'react';
import { HandCoins, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { LIVE_MS, useLoad, type Debt } from './api';
import { Face, Label, List, Loading, relativeDay, Row, StatusBadge } from './parts';

export function DebtRows({ debts, onOpen }: { debts: Debt[]; onOpen: (id: string) => void }) {
  return (
    <List>
      {debts.map((d) => (
        <Row
          key={d.id}
          lead={<Face person={d.other} />}
          title={<span className="truncate">{d.reason}</span>}
          sub={`${d.direction === 'owes_me' ? `${d.other.name} owes you` : `You owe ${d.other.name}`}${d.next ? ` · due ${relativeDay(d.next.date)}` : ''}`}
          right={
            <span className="flex flex-col items-end gap-1">
              <span className={cn('tabular font-semibold', d.left <= 0 ? 'text-text-3' : d.direction === 'owes_me' ? 'text-positive' : 'text-caution')}>{formatMoney(d.left > 0 ? d.left : d.amount, d.currency)}</span>
              {d.status !== 'open' && <StatusBadge status={d.status} />}
            </span>
          }
          onClick={() => onOpen(d.id)}
        />
      ))}
    </List>
  );
}

export function DebtsTab({ onOpen, onAdd }: { onOpen: (id: string) => void; onAdd: () => void }) {
  const { data, error, reload } = useLoad<{ open: Debt[]; closed: Debt[] }>('/social/debts', LIVE_MS);
  const [history, setHistory] = useState(false);
  if (!data) return <Loading error={error} retry={reload} />;
  const groups = [
    { label: 'Owed to you', list: data.open.filter((d) => d.direction === 'owes_me') },
    { label: 'You owe', list: data.open.filter((d) => d.direction === 'i_owe') },
  ];
  return (
    <div className="flex flex-col gap-5">
      {data.open.length === 0 ? (
        <EmptyState
          icon={HandCoins}
          title="Nobody owes anybody"
          description="A rare and beautiful moment. When someone borrows a tenner, write it here with a date."
          action={
            <Button onClick={onAdd}>
              <Plus /> Add an IOU
            </Button>
          }
        />
      ) : (
        <>
          <Button variant="secondary" className="self-start" onClick={onAdd}>
            <Plus /> Add an IOU
          </Button>
          {groups.map(
            (g) =>
              g.list.length > 0 && (
                <section key={g.label} className="flex flex-col gap-2">
                  <Label>{g.label}</Label>
                  <DebtRows debts={g.list} onOpen={onOpen} />
                </section>
              ),
          )}
        </>
      )}
      {data.closed.length > 0 && (
        <section className="flex flex-col gap-2">
          <Button variant="ghost" size="sm" className="h-11 self-start" aria-expanded={history} onClick={() => setHistory(!history)}>
            {history ? 'Hide' : 'Show'} settled ({data.closed.length})
          </Button>
          {history && <DebtRows debts={data.closed} onOpen={onOpen} />}
        </section>
      )}
    </div>
  );
}
