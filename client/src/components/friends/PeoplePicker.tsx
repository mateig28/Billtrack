import { useState } from 'react';
import { Plus, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Input } from '@/components/ui/input';
import api from '@/lib/api';
import { useAction, type Person } from './api';

/** Name-only person for someone who isn't on Vireo. */
export function GuestAdder({ onAdded }: { onAdded: (guest: Person) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const { busy, run } = useAction();
  const add = () => {
    if (!name.trim()) return;
    void run('guest', async () => {
      const { data } = await api.post<Person>('/social/guests', { name: name.trim() });
      onAdded(data);
      setName('');
      setOpen(false);
    });
  };
  if (!open)
    return (
      <Button type="button" variant="ghost" size="sm" className="h-11 self-start" onClick={() => setOpen(true)}>
        <UserPlus /> Someone not on Vireo
      </Button>
    );
  return (
    <div className="flex gap-2">
      <Input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add();
          }
        }}
        maxLength={40}
        placeholder="Their name, e.g. Dad"
        aria-label="Guest name"
      />
      <Button type="button" variant="secondary" loading={busy === 'guest'} disabled={!name.trim()} onClick={add}>
        <Plus /> Add
      </Button>
    </div>
  );
}

/** Toggle chips for choosing who is in. */
export function PeopleChips({ people, selected, onToggle, me }: { people: Person[]; selected: string[]; onToggle: (party: string) => void; me: string }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Who is in">
      {people.map((p) => (
        <Chip key={p.party} selected={selected.includes(p.party)} onClick={() => onToggle(p.party)} className="h-11">
          {p.party === me ? 'You' : p.name}
          {p.isBot ? ' · test' : p.isGuest ? ' · guest' : ''}
        </Chip>
      ))}
    </div>
  );
}
