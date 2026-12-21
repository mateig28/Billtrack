import { useState } from 'react';
import { Clock, LogOut, Trash2 } from 'lucide-react';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Sheet } from '@/components/ui/sheet';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { User } from '@/types';

function DeleteAccountSheet({ open, onOpenChange, username }: { open: boolean; onOpenChange: (o: boolean) => void; username: string }) {
  const { deleteAccount } = useAuth();
  const { showToast } = useToast();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const matches = typed.trim().toLowerCase() === username.toLowerCase() || typed.trim() === 'DELETE';

  const close = (o: boolean) => {
    if (busy) return;
    if (!o) setTyped('');
    onOpenChange(o);
  };

  const confirm = async () => {
    if (!matches) return;
    setBusy(true);
    try {
      await deleteAccount();
      showToast('Your account is gone. Thanks for growing with us.');
    } catch (err) {
      showToast(apiErrorMessage(err, "Couldn't delete your account. Try again."), 'error');
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={close}
      title="Delete your account?"
      description="This can’t be undone."
      footer={
        <>
          <Button variant="ghost" className="flex-1" onClick={() => close(false)} disabled={busy}>
            Keep my account
          </Button>
          <Button variant="danger" className="flex-1" onClick={confirm} disabled={!matches} loading={busy}>
            <Trash2 /> Delete forever
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          confirm();
        }}
      >
        <p className="text-sm leading-relaxed text-text-2">
          Every transaction, budget, goal, subcategory and setting tied to <span className="font-medium text-text">{username}</span> will be
          erased from Vireo right away. There’s no backup and no undo.
        </p>
        <Field label={`Type “${username}” to confirm`} htmlFor="del-confirm">
          <Input
            id="del-confirm"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder={username}
          />
        </Field>
      </form>
    </Sheet>
  );
}

export function AccountCard({ user }: { user: User }) {
  const { isDemo, isAdmin, logout } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <Card>
      <div className="flex flex-col gap-1">
        <CardTitle>Account</CardTitle>
        <CardDescription>Who you are around here.</CardDescription>
      </div>
      <div className="flex items-center gap-3">
        <Avatar name={user.displayName || user.username} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium text-text">@{user.username}</span>
          <span className="text-caption text-text-3">Joined {formatDate(user.createdAt)}</span>
        </div>
        {isDemo ? <Badge tone="caution">Demo</Badge> : isAdmin ? <Badge tone="brand">Admin</Badge> : <Badge>Member</Badge>}
      </div>

      {isDemo && (
        <div className="flex items-start gap-2.5 rounded-md border border-border bg-surface-2 px-3 py-2.5 text-sm text-text-2">
          <Clock className="mt-0.5 size-4 shrink-0 text-text-3" aria-hidden="true" />
          <span>
            This is a demo account — it resets by itself in 24h. Nothing to delete.
          </span>
        </div>
      )}

      <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:justify-between">
        <Button variant="secondary" onClick={() => logout()}>
          <LogOut /> Log out
        </Button>
        {!isDemo && (
          <Button variant="danger" onClick={() => setOpen(true)}>
            <Trash2 /> Delete my account
          </Button>
        )}
      </div>

      {!isDemo && <DeleteAccountSheet open={open} onOpenChange={setOpen} username={user.username} />}
    </Card>
  );
}
