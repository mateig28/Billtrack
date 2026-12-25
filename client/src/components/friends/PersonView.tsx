// What is between you and one person. Nothing about their own money is ever shown.
import { Link } from 'react-router-dom';
import { Bell, HandCoins, Receipt, Trophy, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import api from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { inviteLink, LIVE_MS, shareText, useAction, useLoad, type Friends, type Me, type Profile } from './api';
import { DebtRows } from './DebtsTab';
import { BackButton, ConfirmButton, Face, Label, List, Loading, Net, PersonTag, relativeDay, Row, selectClass } from './parts';
import type { SettlePreset } from './SettleSheet';

interface Props {
  party: string;
  friends: Friends | null;
  onBack: () => void;
  onSplit: (party: string) => void;
  onIou: (party: string) => void;
  onSettle: (preset: SettlePreset) => void;
  onDebt: (id: string) => void;
  onGroup: (id: string) => void;
}

export function PersonView({ party, friends, onBack, onSplit, onIou, onSettle, onDebt, onGroup }: Props) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { data, error, reload } = useLoad<Profile>(`/social/people/${party}`, LIVE_MS);
  const me = useLoad<Me>('/social/me');
  const { busy, run } = useAction();
  if (!data)
    return (
      <div className="flex flex-col gap-4">
        <BackButton onClick={onBack} />
        <Loading error={error} retry={reload} />
      </div>
    );
  const { person, net } = data;
  const nudgeable = data.debts.find((d) => d.direction === 'owes_me');
  const canAct = data.isFriend || person.isGuest;
  const invite = () =>
    void shareText(`Track what we owe each other on Vireo: ${inviteLink(me.data!.code)}`).then((r) => r !== 'shared' && showToast(r === 'copied' ? 'Invite copied.' : 'Couldn’t share that.'));

  return (
    <div className="flex flex-col gap-5">
      <BackButton onClick={onBack} label="Friends" />
      <Card className="items-center text-center">
        <Face person={person} size="lg" />
        <div className="flex flex-col items-center gap-1">
          <h2 className="font-display-tight text-2xl text-text">{person.name}</h2>
          <p className="flex items-center gap-2 text-caption text-text-3">
            {person.handle && `@${person.handle}`} <PersonTag person={person} />
          </p>
        </div>
        <div className="text-lg">
          <Net net={net} stacked={false} />
        </div>
        <div className="flex w-full flex-wrap justify-center gap-2">
          {canAct && (
            <>
              <Button onClick={() => onSplit(party)}>
                <Receipt /> Split a bill
              </Button>
              <Button variant="secondary" onClick={() => onIou(party)}>
                <HandCoins /> Add IOU
              </Button>
            </>
          )}
          {net !== 0 && (
            <Button variant="secondary" onClick={() => onSettle({ person, net })}>
              <Wallet /> Settle up
            </Button>
          )}
          {nudgeable && (
            <Button variant="secondary" onClick={() => onDebt(nudgeable.id)}>
              <Bell /> {person.isGuest ? 'Remind' : 'Nudge'}
            </Button>
          )}
          {data.isFriend && (
            <Button asChild variant="secondary">
              <Link to="/goals?tab=challenges">
                <Trophy /> Start a challenge
              </Link>
            </Button>
          )}
        </div>
      </Card>

      {data.debts.length > 0 && (
        <section className="flex flex-col gap-2">
          <Label>Open between you</Label>
          <DebtRows debts={data.debts} onOpen={onDebt} />
        </section>
      )}
      {data.groups.length > 0 && (
        <section className="flex flex-col gap-2">
          <Label>Shared groups</Label>
          <List>
            {data.groups.map((g) => (
              <Row key={g.id} lead={<span className="text-xl">{g.emoji}</span>} title={g.name} onClick={() => onGroup(g.id)} chevron />
            ))}
          </List>
        </section>
      )}
      {data.challenges.length > 0 && (
        <section className="flex flex-col gap-2">
          <Label>Challenges together</Label>
          <List>
            {data.challenges.map((c) => (
              <li key={c.id}>
                <Link to="/goals?tab=challenges" className="flex min-h-12 items-center gap-3 px-3.5 text-sm text-text hover:bg-surface-2">
                  <Trophy className="size-4 text-brand-soft" aria-hidden="true" /> {c.title}
                </Link>
              </li>
            ))}
          </List>
        </section>
      )}
      {data.activity.length > 0 && (
        <section className="flex flex-col gap-2">
          <Label>Recent</Label>
          <List>
            {data.activity.map((a) => (
              <li key={a.id}>
                <Link to={a.link} className="flex min-h-14 items-center gap-3 px-3.5 py-2 hover:bg-surface-2">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm text-text">{a.title}</span>
                    <span className="truncate text-caption text-text-3">
                      {a.detail} · {relativeDay(a.at)}
                    </span>
                  </span>
                  {a.amount !== undefined && <span className="tabular text-sm text-text">{formatMoney(a.amount, a.currency)}</span>}
                </Link>
              </li>
            ))}
          </List>
        </section>
      )}

      {person.isGuest ? (
        <Card>
          <p className="text-sm text-text-2">{person.name} isn’t on Vireo, so this history is only yours.</p>
          {me.data && (
            <Button variant="secondary" onClick={invite}>
              Invite to Vireo
            </Button>
          )}
          {friends && friends.friends.length > 0 && !user!.isDemo && (
            <label className="flex flex-col gap-1.5 text-caption text-text-2">
              Already joined? Move this history to their account
              <select
                className={selectClass}
                value=""
                disabled={busy === 'link'}
                onChange={(e) => {
                  const userId = e.target.value;
                  if (userId) void run('link', () => api.post(`/social/guests/${party}/link`, { userId }), 'History moved.').then((ok) => ok && onBack());
                }}
              >
                <option value="">Pick a friend</option>
                {friends.friends.map((f) => (
                  <option key={f.party} value={f.party}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <ConfirmButton variant="ghost" size="sm" className="h-11 text-negative" confirm="Remove this guest?" onConfirm={() => void run('remove', () => api.delete(`/social/guests/${party}`), 'Removed.').then((ok) => ok && onBack())}>
            Remove guest
          </ConfirmButton>
        </Card>
      ) : (
        data.isFriend && (
          <div className="flex flex-wrap justify-center gap-1">
            <ConfirmButton variant="ghost" size="sm" className="h-11" confirm={net ? 'There’s still a balance. Remove anyway?' : 'Remove this friend?'} onConfirm={() => void run('remove', () => api.delete(`/social/friends/${party}`), 'Removed.').then((ok) => ok && onBack())}>
              Remove friend
            </ConfirmButton>
            <ConfirmButton variant="ghost" size="sm" className="h-11 text-negative" confirm="Block them?" onConfirm={() => void run('block', () => api.post(`/social/friends/${party}/block`), 'Blocked.').then((ok) => ok && onBack())}>
              Block
            </ConfirmButton>
          </div>
        )
      )}
    </div>
  );
}
