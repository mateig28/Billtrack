import { Link } from 'react-router-dom';
import { Bell, CheckCircle2, HandCoins, Inbox, Receipt, Trophy, Wallet, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import api from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { LIVE_MS, useAction, useLoad, type Action, type Feed, type FeedEntry } from './api';
import { Face, List, Loading, PersonTag, relativeDay } from './parts';

export type FeedFilter = 'all' | 'action' | 'groups';
const FILTERS: { value: FeedFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'action', label: 'Needs action' },
  { value: 'groups', label: 'Groups' },
];
const ICONS: Record<FeedEntry['kind'], LucideIcon> = { expense: Receipt, payment: Wallet, debt: HandCoins, nudge: Bell, challenge: Trophy };

const line = (a: Action) => {
  const amount = a.amount !== undefined ? formatMoney(a.amount, a.currency) : '';
  switch (a.kind) {
    case 'request':
      return `${a.person.name} wants to be friends`;
    case 'payment':
      return `${a.person.name} says they paid you ${amount}`;
    case 'share':
      return `${a.person.name} added “${a.title}”. Your share: ${amount}`;
    case 'dispute':
      return `${a.person.name} ${a.title}`;
    case 'due':
      return `Pay ${a.person.name} ${amount} for ${a.title}, due ${relativeDay(a.date!)}`;
    default:
      return `${a.person.name}’s ${amount} for ${a.title} is overdue`;
  }
};

function ActionCard({ action, onOpen }: { action: Action; onOpen: (link: string) => void }) {
  const { busy, run } = useAction();
  const act = (key: string, path: string, done: string, body?: unknown) => void run(key, () => api.post(path, body), done);
  const quick =
    action.kind === 'request'
      ? { yes: 'Accept', yesPath: `/social/requests/${action.id}/accept`, no: 'Decline', noPath: `/social/requests/${action.id}/decline` }
      : action.kind === 'payment'
        ? { yes: 'Confirm', yesPath: `/social/payments/${action.id}/confirm`, no: 'Not received', noPath: `/social/payments/${action.id}/reject` }
        : null;
  return (
    <li className="flex gap-3 px-3.5 py-3">
      <Face person={action.person} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="text-sm break-words text-text">
          {line(action)} <PersonTag person={action.person} />
        </p>
        <div className="flex flex-wrap gap-2">
          {quick ? (
            <>
              <Button size="sm" className="h-11" loading={busy === 'yes'} onClick={() => act('yes', quick.yesPath, action.kind === 'request' ? 'You’re friends now.' : 'Confirmed. All tidy.')}>
                {quick.yes}
              </Button>
              <Button size="sm" variant="ghost" className="h-11" loading={busy === 'no'} onClick={() => act('no', quick.noPath, 'Done.')}>
                {quick.no}
              </Button>
            </>
          ) : action.kind === 'share' ? (
            <>
              <Button size="sm" className="h-11" loading={busy === 'yes'} onClick={() => act('yes', `/social/expenses/${action.id}/respond`, 'Accepted.', { accept: true })}>
                Accept
              </Button>
              <Button size="sm" variant="ghost" className="h-11" onClick={() => onOpen(action.link)}>
                Details
              </Button>
            </>
          ) : (
            <Button size="sm" variant="secondary" className="h-11" onClick={() => onOpen(action.link)}>
              {action.kind === 'due' ? 'Pay or check' : action.kind === 'overdue' ? 'Nudge or settle' : 'Sort it out'}
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

export function FeedTab({ filter, onFilter, onOpen }: { filter: FeedFilter; onFilter: (f: FeedFilter) => void; onOpen: (link: string) => void }) {
  const { data, error, reload } = useLoad<Feed>(`/social/feed?filter=${filter}`, LIVE_MS);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter activity">
        {FILTERS.map((f) => (
          <Chip key={f.value} selected={filter === f.value} onClick={() => onFilter(f.value)} className="h-11">
            {f.label}
          </Chip>
        ))}
      </div>
      {!data ? (
        <Loading error={error} retry={reload} />
      ) : (
        <>
          {filter !== 'groups' && data.actions.length > 0 && (
            <List className="border-brand-soft/40">
              {data.actions.map((a) => (
                <ActionCard key={`${a.kind}:${a.id}:${a.person.party}`} action={a} onOpen={onOpen} />
              ))}
            </List>
          )}
          {filter === 'action' && data.actions.length === 0 && <EmptyState icon={CheckCircle2} title="All caught up" description="Nothing is waiting on you. Enjoy it." />}
          {data.items.length > 0 && (
            <List>
              {data.items.map((item) => {
                const Icon = ICONS[item.kind];
                return (
                  <li key={item.id}>
                    <Link to={item.link} className="flex min-h-14 items-center gap-3 px-3.5 py-2.5 outline-none transition-colors hover:bg-surface-2 focus-visible:bg-surface-2">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-3 text-text-2">
                        <Icon className="size-4.5" aria-hidden="true" />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium text-text">{item.title}</span>
                        <span className="truncate text-caption text-text-3">
                          {item.detail} · {relativeDay(item.at)}
                        </span>
                      </span>
                      {item.amount !== undefined && <span className="tabular text-sm font-semibold text-text">{formatMoney(item.amount, item.currency)}</span>}
                    </Link>
                  </li>
                );
              })}
            </List>
          )}
          {filter !== 'action' && data.items.length === 0 && data.actions.length === 0 && <EmptyState icon={Inbox} title="Quiet in here" description="Splits, payments and IOUs show up as they happen." />}
        </>
      )}
    </div>
  );
}
