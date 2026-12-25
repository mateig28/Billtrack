import { useState, type FormEvent } from 'react';
import { UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/context/ToastContext';
import api, { apiErrorMessage } from '@/lib/api';
import { dataChanged } from '@/lib/events';
import { type Me } from './api';
import { MyCode } from './MyCode';

/** An invite link or a friend code; anything else is read as a handle. */
const asRequest = (raw: string) => (/\/add\/|^\s*vr-?[a-z0-9]{4}-?[a-z0-9]{2}\s*$/i.test(raw) ? { code: raw.trim() } : { handle: raw.trim() });

function AddBy({ onDone }: { onDone: () => void }) {
  const { showToast } = useToast();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    setSending(true);
    setError(null);
    try {
      const { data } = await api.post<{ status: string; name: string }>('/social/requests', asRequest(value));
      showToast(data.status === 'accepted' ? `You and ${data.name} are friends.` : `Request sent to ${data.name}.`);
      dataChanged();
      onDone();
    } catch (err) {
      setError(apiErrorMessage(err));
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field label="Handle, friend code or invite link" htmlFor="add-friend" error={error ?? undefined} hint="Exact matches only. There’s no browsing strangers here.">
        <Input id="add-friend" value={value} onChange={(e) => setValue(e.target.value)} placeholder="@sam.saves or VR-7K2M-Q9" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={200} />
      </Field>
      <Button type="submit" size="lg" block loading={sending} disabled={!value.trim()}>
        <UserPlus /> Send request
      </Button>
    </form>
  );
}

export function AddFriendSheet({ open, me, onClose, onChange, onBuddy }: { open: boolean; me: Me | null; onClose: () => void; onChange: () => void; onBuddy: () => void }) {
  const [view, setView] = useState<'add' | 'code'>('add');
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} title="Add a friend" description="They see your name and handle. Never your money.">
      <div className="flex flex-col gap-4">
        <Segmented
          label="How to add"
          block
          value={view}
          onChange={setView}
          options={[
            { value: 'add', label: 'Add them' },
            { value: 'code', label: 'My code' },
          ]}
        />
        {view === 'code' ? (
          me && <MyCode me={me} onChange={onChange} />
        ) : (
          <>
            <AddBy onDone={onClose} />
            <p className="text-center text-caption text-text-3">
              Nobody to add yet?{' '}
              <button type="button" onClick={onBuddy} className="relative font-medium text-brand-soft underline underline-offset-4 after:absolute after:-inset-3">
                Try with Vee, our test friend
              </button>
            </p>
          </>
        )}
      </div>
    </Sheet>
  );
}
