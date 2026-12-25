// Friends: balances, groups, IOUs and the shared feed. Deep links live in the address bar:
// ?tab=debts|groups|feed&filter=action · ?person= · ?group= · ?debt= · ?expense= · ?split=new|<transactionId>&group=&with=&bill= · ?iou=new · ?add=1
import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Receipt, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { Sheet } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tip } from '@/components/ui/tip';
import { useToast } from '@/context/ToastContext';
import api from '@/lib/api';
import { dataChanged } from '@/lib/events';
import { LIVE_MS, useAction, useLoad, type Friends, type Me } from './api';
import { AddFriendSheet } from './AddFriendSheet';
import { DebtSheet } from './DebtSheet';
import { DebtsTab } from './DebtsTab';
import { ExpenseSheet } from './ExpenseSheet';
import { FeedTab, type FeedFilter } from './FeedTab';
import { FriendsTab } from './FriendsTab';
import { GroupsTab } from './GroupsTab';
import { GroupView } from './GroupView';
import { HandleInput } from './HandleForm';
import { sendPendingInvite } from './invite';
import { IouSheet, type IouPreset } from './IouSheet';
import { Loading } from './parts';
import { PersonView } from './PersonView';
import { SettleSheet, type SettlePreset } from './SettleSheet';
import { SplitSheet, type SplitPreset } from './SplitSheet';

const TABS = ['friends', 'groups', 'debts', 'feed'] as const;

/** Accounts without a handle are asked once per visit; "Later" is fine. */
function HandlePrompt({ me, onDone }: { me: Me; onDone: () => void }) {
  const [open, setOpen] = useState(true);
  const [handle, setHandle] = useState(me.suggestion);
  const { busy, run } = useAction();
  const save = (e: FormEvent) => {
    e.preventDefault();
    void run('handle', () => api.put('/social/handle', { handle }), 'Nice handle.').then((ok) => ok && onDone());
  };
  return (
    <Sheet open={open} onOpenChange={setOpen} title="Pick your handle" description="So friends can find you without knowing your login.">
      <form onSubmit={save} className="flex flex-col gap-4">
        <HandleInput value={handle} onChange={setHandle} id="prompt-handle" />
        <Button type="submit" size="lg" block loading={busy === 'handle'} disabled={handle.length < 3}>
          That’s me
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Later
        </Button>
      </form>
    </Sheet>
  );
}

export function FriendsPage() {
  const [params, setParams] = useSearchParams();
  const { showToast } = useToast();
  const friends = useLoad<Friends>('/social/friends', LIVE_MS);
  const me = useLoad<Me>('/social/me');
  const { run } = useAction();
  const [adding, setAdding] = useState(false);
  const [split, setSplit] = useState<SplitPreset | null>(null);
  const [iou, setIou] = useState<IouPreset | null>(null);
  const [settle, setSettle] = useState<SettlePreset | null>(null);

  /** Changes some of the query, keeping the rest. null removes a key. */
  const patch = (changes: Record<string, string | null>, replace = false) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value === null) next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace },
    );

  const person = params.get('person');
  const group = params.get('group');
  const filter = (['action', 'groups'].includes(params.get('filter') ?? '') ? params.get('filter') : 'all') as FeedFilter;
  const tab = TABS.find((t) => t === params.get('tab')) ?? (params.get('filter') ? 'feed' : 'friends');

  // "Split this", the + menu and bill reminders arrive as ?split=; the sheet takes over from the address.
  const wanted = params.get('split');
  useEffect(() => {
    if (!wanted) return;
    setSplit({ txId: wanted === 'new' ? undefined : wanted, groupId: params.get('group') ?? undefined, withParty: params.get('with') ?? undefined, billId: params.get('bill') ?? undefined });
    patch({ split: null, with: null, bill: null }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  const wantsIou = params.has('iou');
  const wantsFriend = params.has('add');
  useEffect(() => {
    if (!wantsIou && !wantsFriend) return;
    if (wantsIou) setIou({});
    if (wantsFriend) setAdding(true);
    patch({ iou: null, add: null }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsIou, wantsFriend]);

  // An invite link opened before signing up.
  useEffect(() => {
    void sendPendingInvite().then((result) => {
      if (!result) return;
      showToast(result.message, result.ok ? 'success' : 'error');
      dataChanged();
    });
  }, [showToast]);

  const openLink = (link: string) => {
    const query = new URL(link, window.location.origin).searchParams;
    setParams(query);
  };
  const addBuddy = () => {
    void run('vee', () => api.post('/social/buddy'), 'Vee’s in. Split something.').then((ok) => ok && setAdding(false));
  };
  const openPerson = (party: string) => patch({ person: party, group: null });
  const openGroup = (id: string) => patch({ group: id, person: null, tab: 'groups' });
  const openDebt = (id: string) => patch({ debt: id });
  const openExpense = (id: string) => patch({ expense: id });

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      {!person && !group && (
        <PageHeader
          title="Friends"
          description="Split it, lend it, keep the friendship."
          actions={
            <>
              <Button variant="secondary" onClick={() => setAdding(true)}>
                <UserPlus aria-hidden="true" /> Add friend
              </Button>
              <Button onClick={() => setSplit({})}>
                <Receipt aria-hidden="true" /> Split a bill
              </Button>
            </>
          }
        />
      )}

      {person ? (
        <PersonView
          party={person}
          friends={friends.data}
          onBack={() => patch({ person: null })}
          onSplit={(party) => setSplit({ withParty: party })}
          onIou={(party) => setIou({ other: party })}
          onSettle={setSettle}
          onDebt={openDebt}
          onGroup={openGroup}
        />
      ) : group ? (
        <GroupView id={group} onBack={() => patch({ group: null })} onSplit={(groupId) => setSplit({ groupId })} onSettle={setSettle} onExpense={openExpense} />
      ) : (
        <Tabs value={tab} onValueChange={(v) => setParams(v === 'friends' ? {} : { tab: v }, { replace: true })}>
          <TabsList>
            <TabsTrigger value="friends">Friends</TabsTrigger>
            <TabsTrigger value="groups">Groups</TabsTrigger>
            <TabsTrigger value="debts">Debts</TabsTrigger>
            <TabsTrigger value="feed">Feed</TabsTrigger>
          </TabsList>
          <TabsContent value="friends" className="flex flex-col gap-4">
            <Tip id="friends">Friends only see what you share with them. Never your balance or your transactions.</Tip>
            {friends.data ? <FriendsTab data={friends.data} onOpen={openPerson} onAdd={() => setAdding(true)} onBuddy={addBuddy} /> : <Loading error={friends.error} retry={friends.reload} />}
          </TabsContent>
          <TabsContent value="groups">
            <GroupsTab onOpen={openGroup} />
          </TabsContent>
          <TabsContent value="debts">
            <DebtsTab onOpen={openDebt} onAdd={() => setIou({})} />
          </TabsContent>
          <TabsContent value="feed">
            <FeedTab filter={filter} onFilter={(f) => patch({ tab: 'feed', filter: f === 'all' ? null : f }, true)} onOpen={openLink} />
          </TabsContent>
        </Tabs>
      )}

      {me.data && !me.data.handle && <HandlePrompt me={me.data} onDone={me.reload} />}
      <AddFriendSheet open={adding} me={me.data} onClose={() => setAdding(false)} onChange={me.reload} onBuddy={addBuddy} />
      <ExpenseSheet
        id={params.get('expense')}
        onClose={() => patch({ expense: null }, true)}
        onEdit={(expense) => {
          patch({ expense: null }, true);
          setSplit({ expense });
        }}
      />
      <DebtSheet
        id={params.get('debt')}
        onClose={() => patch({ debt: null }, true)}
        onSettle={(preset) => {
          patch({ debt: null }, true);
          setSettle(preset);
        }}
        onExpense={(id) => patch({ debt: null, expense: id }, true)}
      />
      <SplitSheet
        preset={split}
        onClose={() => setSplit(null)}
        onDone={(id) => {
          setSplit(null);
          showToast('Split saved.');
          patch({ expense: id });
        }}
      />
      <IouSheet
        preset={iou}
        onClose={() => setIou(null)}
        onDone={() => {
          setIou(null);
          showToast('Written down.');
        }}
      />
      <SettleSheet preset={settle} onClose={() => setSettle(null)} />
    </div>
  );
}
