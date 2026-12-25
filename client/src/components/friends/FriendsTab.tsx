import { UserPlus, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import api from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useAction, type Balance, type Friends } from './api';
import { Face, Label, List, Net, PersonTag, Row } from './parts';

export function FriendsTab({ data, onOpen, onAdd, onBuddy }: { data: Friends; onOpen: (party: string) => void; onAdd: () => void; onBuddy: () => void }) {
  const { busy, run } = useAction();
  const hasVee = data.friends.some((f) => f.handle === 'vireo.buddy');
  const rows = (people: Balance[]) => (
    <List>
      {people.map((p) => (
        <Row
          key={p.party}
          lead={<Face person={p} />}
          title={
            <>
              <span className="truncate">{p.name}</span>
              <PersonTag person={p} />
            </>
          }
          sub={p.handle ? `@${p.handle}` : undefined}
          right={<Net net={p.net} />}
          onClick={() => onOpen(p.party)}
        />
      ))}
    </List>
  );

  return (
    <div className="flex flex-col gap-5">
      {(data.owedToYou > 0 || data.youOwe > 0) && (
        <Card className="grid grid-cols-2 gap-3">
          <p className="flex flex-col">
            <span className="text-caption text-text-3">You’re owed</span>
            <span className="tabular text-2xl font-semibold text-positive">{formatMoney(data.owedToYou)}</span>
          </p>
          <p className="flex flex-col">
            <span className="text-caption text-text-3">You owe</span>
            <span className={cn('tabular text-2xl font-semibold', data.youOwe > 0 ? 'text-caution' : 'text-text')}>{formatMoney(data.youOwe)}</span>
          </p>
        </Card>
      )}

      {data.incoming.length > 0 && (
        <section className="flex flex-col gap-2">
          <Label>Wants to be friends</Label>
          <List>
            {data.incoming.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-3.5 py-3">
                <Face person={r} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-text">{r.name}</span>
                  {r.handle && <span className="block truncate text-caption text-text-3">@{r.handle}</span>}
                </span>
                <span className="flex gap-2">
                  <Button size="sm" className="h-11" loading={busy === r.id} onClick={() => void run(r.id, () => api.post(`/social/requests/${r.id}/accept`), `You and ${r.name} are friends.`)}>
                    Accept
                  </Button>
                  <Button size="sm" variant="ghost" className="h-11" onClick={() => void run(`d${r.id}`, () => api.post(`/social/requests/${r.id}/decline`), 'Declined.')}>
                    Decline
                  </Button>
                </span>
              </li>
            ))}
          </List>
        </section>
      )}

      {data.friends.length > 0 ? (
        <section className="flex flex-col gap-2">
          <Label>Friends</Label>
          {rows(data.friends)}
        </section>
      ) : (
        <EmptyState
          icon={Users}
          title="Money’s better with company"
          description="Add a friend to split bills and keep score kindly. No friends on Vireo yet? Practise with Vee."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={onAdd}>
                <UserPlus /> Add a friend
              </Button>
              {!hasVee && (
                <Button variant="secondary" loading={busy === 'vee'} onClick={onBuddy}>
                  Add Vee, the test friend
                </Button>
              )}
            </div>
          }
        />
      )}

      {data.guests.length > 0 && (
        <section className="flex flex-col gap-2">
          <Label>Not on Vireo</Label>
          {rows(data.guests)}
        </section>
      )}
      {data.others.length > 0 && (
        <section className="flex flex-col gap-2">
          <Label>Still open with</Label>
          {rows(data.others)}
        </section>
      )}

      {data.outgoing.length > 0 && (
        <section className="flex flex-col gap-2">
          <Label>Waiting for them</Label>
          <List>
            {data.outgoing.map((r) => (
              <Row
                key={r.id}
                lead={<Face person={r} size="sm" />}
                title={r.name}
                right={
                  <Button size="sm" variant="ghost" className="h-11" onClick={() => void run(r.id, () => api.delete(`/social/requests/${r.id}`), 'Request cancelled.')}>
                    Cancel
                  </Button>
                }
              />
            ))}
          </List>
        </section>
      )}

      {data.blocked.length > 0 && (
        <section className="flex flex-col gap-2">
          <Label>Blocked</Label>
          <List>
            {data.blocked.map((p) => (
              <Row
                key={p.party}
                title={p.name}
                right={
                  <Button size="sm" variant="ghost" className="h-11" onClick={() => void run(p.party, () => api.delete(`/social/blocks/${p.party}`), 'Unblocked.')}>
                    Unblock
                  </Button>
                }
              />
            ))}
          </List>
        </section>
      )}
    </div>
  );
}
