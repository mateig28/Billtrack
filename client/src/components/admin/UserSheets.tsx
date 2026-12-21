import { useState, type FormEvent } from 'react';
import { Trash2, UserPlus } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { useToast } from '@/context/ToastContext';
import api, { apiErrorMessage } from '@/lib/api';

export interface AdminUser {
  id: string;
  username: string;
  role: string;
  createdAt: string;
}

type Role = 'user' | 'admin';
const ROLE_OPTIONS = [
  { value: 'user' as Role, label: 'User' },
  { value: 'admin' as Role, label: 'Admin' },
];

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

export function CreateUserSheet({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: () => void }) {
  const { showToast } = useToast();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('user');
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setUsername('');
    setPassword('');
    setRole('user');
    setErrors({});
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    const u = username.trim().toLowerCase();
    const errs: typeof errors = {};
    if (!USERNAME_RE.test(u)) errs.username = 'Usernames are 3–20 characters: lowercase letters, numbers and _';
    else if (u.startsWith('demo_')) errs.username = 'Names starting with demo_ are reserved';
    if (password.length < 8) errs.password = 'Passwords need at least 8 characters';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await api.post('/admin/users', { username: u, password, role });
      showToast(`${u} is in`);
      reset();
      onOpenChange(false);
      onCreated();
    } catch (err) {
      showToast(apiErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
      title="New user"
      description="They can change their profile once they log in."
      footer={
        <Button block onClick={() => submit()} loading={busy}>
          <UserPlus /> Create user
        </Button>
      }
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field label="Username" htmlFor="nu-name" error={errors.username}>
          <Input
            id="nu-name"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoCapitalize="off"
            autoComplete="off"
            spellCheck={false}
            maxLength={20}
            aria-invalid={!!errors.username}
          />
        </Field>
        <Field label="Password" htmlFor="nu-pass" error={errors.password} hint="At least 8 characters.">
          <Input
            id="nu-pass"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            aria-invalid={!!errors.password}
          />
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-caption font-medium text-text-2">Role</span>
          <Segmented block label="Role" value={role} onChange={setRole} options={ROLE_OPTIONS} />
        </div>
        <button type="submit" className="sr-only" tabIndex={-1}>
          Create
        </button>
      </form>
    </Sheet>
  );
}

export function ManageUserSheet({
  user,
  isSelf,
  onOpenChange,
  onChanged,
}: {
  user: AdminUser | null;
  isSelf: boolean;
  onOpenChange: (o: boolean) => void;
  onChanged: () => void;
}) {
  const { showToast } = useToast();
  const [role, setRole] = useState<Role>((user?.role as Role) ?? 'user');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!user) return null;
  const dirty = role !== user.role || password.length > 0;

  const save = async () => {
    if (password && password.length < 8) {
      setError('Passwords need at least 8 characters');
      return;
    }
    setBusy('save');
    try {
      await api.put(`/admin/users/${user.id}`, {
        ...(role !== user.role && { role }),
        ...(password && { password }),
      });
      showToast(`${user.username} updated`);
      onOpenChange(false);
      onChanged();
    } catch (err) {
      showToast(apiErrorMessage(err), 'error');
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy('delete');
    try {
      await api.delete(`/admin/users/${user.id}`);
      showToast(`${user.username} deleted`);
      onOpenChange(false);
      onChanged();
    } catch (err) {
      showToast(apiErrorMessage(err), 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet open onOpenChange={onOpenChange} title={`@${user.username}`} description={isSelf ? 'That’s you.' : 'Change their role or reset their password.'}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <span className="text-caption font-medium text-text-2">Role</span>
          {isSelf ? (
            <p className="text-sm text-text-3">You can’t demote yourself here. Ask another admin.</p>
          ) : (
            <Segmented block label="Role" value={role} onChange={setRole} options={ROLE_OPTIONS} />
          )}
        </div>
        <Field label="New password" htmlFor="mu-pass" error={error} hint="Leave empty to keep the current one.">
          <Input
            id="mu-pass"
            type="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(undefined);
            }}
            autoComplete="new-password"
            aria-invalid={!!error}
          />
        </Field>
        <Button block onClick={save} disabled={!dirty} loading={busy === 'save'}>
          Save changes
        </Button>

        {!isSelf && (
          <div className="flex flex-col gap-3 border-t border-border pt-4">
            {confirmDelete ? (
              <>
                <p className="text-sm text-text-2">
                  Delete <span className="font-medium text-text">{user.username}</span> and everything they logged? No undo.
                </p>
                <div className="flex gap-2">
                  <Button variant="ghost" className="flex-1" onClick={() => setConfirmDelete(false)}>
                    Cancel
                  </Button>
                  <Button variant="danger" className="flex-1" onClick={remove} loading={busy === 'delete'}>
                    <Trash2 /> Delete user
                  </Button>
                </div>
              </>
            ) : (
              <Button variant="danger" block onClick={() => setConfirmDelete(true)}>
                <Trash2 /> Delete user
              </Button>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
