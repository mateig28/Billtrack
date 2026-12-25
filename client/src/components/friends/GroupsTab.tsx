import { useState, type FormEvent } from 'react';
import { Plus, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Sheet } from '@/components/ui/sheet';
import api from '@/lib/api';
import { LIVE_MS, useAction, useLoad, type Contact, type GroupSummary, type Person } from './api';
import { GuestAdder, PeopleChips } from './PeoplePicker';
import { List, Loading, Net, Row } from './parts';

export const EMOJIS = ['🏠', '✈️', '🎉', '🍕', '🚗', '🎓', '🏕️', '👥'];
const TYPES = [
  { value: 'flat', label: 'Flat' },
  { value: 'trip', label: 'Trip' },
  { value: 'friends', label: 'Friends' },
  { value: 'other', label: 'Other' },
] as const;

function NewGroup({ onDone }: { onDone: (id: string) => void }) {
  const contacts = useLoad<Contact[]>('/social/contacts');
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🏠');
  const [type, setType] = useState<(typeof TYPES)[number]['value']>('flat');
  const [members, setMembers] = useState<string[]>([]);
  const [added, setAdded] = useState<Person[]>([]);
  const { busy, run } = useAction();
  const people: Person[] = [...(contacts.data ?? []), ...added.filter((a) => !contacts.data?.some((c) => c.party === a.party))];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    void run(
      'group',
      async () => {
        const { data } = await api.post<{ id: string }>('/social/groups', { name: name.trim(), emoji, type, members });
        onDone(data.id);
      },
      'Group made.',
    );
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Name" htmlFor="group-name">
        <Input id="group-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="e.g. Flat 4B" />
      </Field>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Icon">
        {EMOJIS.map((x) => (
          <Chip key={x} selected={emoji === x} onClick={() => setEmoji(x)} className="h-11 w-11 justify-center px-0 text-lg">
            {x}
          </Chip>
        ))}
      </div>
      <Segmented label="Type" block value={type} onChange={setType} options={[...TYPES]} />
      <div className="flex flex-col gap-2">
        <p className="text-caption font-medium text-text-2">Who’s in (you already are)</p>
        {!contacts.data ? (
          <Loading error={contacts.error} retry={contacts.reload} />
        ) : (
          <PeopleChips people={people} selected={members} me="" onToggle={(p) => setMembers((m) => (m.includes(p) ? m.filter((x) => x !== p) : [...m, p]))} />
        )}
        <GuestAdder
          onAdded={(g) => {
            setAdded((l) => [...l, g]);
            setMembers((m) => [...m, g.party]);
          }}
        />
      </div>
      <Button type="submit" size="lg" block loading={busy === 'group'} disabled={!name.trim()}>
        Create group
      </Button>
    </form>
  );
}

export function GroupsTab({ onOpen }: { onOpen: (id: string) => void }) {
  const { data, error, reload } = useLoad<GroupSummary[]>('/social/groups', LIVE_MS);
  const [creating, setCreating] = useState(false);
  if (!data) return <Loading error={error} retry={reload} />;
  const button = (
    <Button onClick={() => setCreating(true)} variant={data.length ? 'secondary' : 'primary'} className="self-start">
      <Plus /> New group
    </Button>
  );
  return (
    <div className="flex flex-col gap-4">
      {data.length === 0 ? (
        <EmptyState icon={Users} title="No groups yet" description="Flat, trip, the Friday crew: put shared costs in one place and stop doing maths in the chat." action={button} />
      ) : (
        <>
          {button}
          <List>
            {data.map((g) => (
              <Row
                key={g.id}
                lead={<span className="grid size-10 place-items-center rounded-full bg-surface-3 text-xl">{g.emoji}</span>}
                title={<span className="truncate">{g.name}</span>}
                sub={`${g.members} people${g.closed ? ' · closed' : g.settled ? ' · settled' : ''}`}
                right={<Net net={g.net} group />}
                onClick={() => onOpen(g.id)}
              />
            ))}
          </List>
        </>
      )}
      <Sheet open={creating} onOpenChange={setCreating} title="New group">
        {creating && (
          <NewGroup
            onDone={(id) => {
              setCreating(false);
              onOpen(id);
            }}
          />
        )}
      </Sheet>
    </div>
  );
}
