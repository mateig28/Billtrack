import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, FlaskConical, RotateCw, Shield, UserPlus, Users } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { StatCard } from '@/components/ui/stat-card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { useAuth } from '@/context/AuthContext';
import api, { apiErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { CreateUserSheet, ManageUserSheet, type AdminUser } from '@/components/admin/UserSheets';

const isDemoUser = (u: AdminUser) => u.username.startsWith('demo_');

function UserRow({ user, isSelf, onClick }: { user: AdminUser; isSelf: boolean; onClick: () => void }) {
  return (
    <li className="border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-16 w-full items-center gap-3 rounded-sm px-1 py-2.5 text-left outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`Manage ${user.username}`}
      >
        <Avatar name={user.username} size="sm" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-text">{user.username}</span>
            {isSelf && <span className="text-caption text-text-3">(you)</span>}
          </span>
          <span className="text-caption text-text-3">Joined {formatDate(user.createdAt)}</span>
        </span>
        {user.role === 'admin' ? (
          <Badge tone="brand">
            <Shield /> Admin
          </Badge>
        ) : isDemoUser(user) ? (
          <Badge tone="caution">Demo</Badge>
        ) : (
          <Badge>User</Badge>
        )}
        <ChevronRight className="size-4 shrink-0 text-text-3" aria-hidden="true" />
      </button>
    </li>
  );
}

export function AdminPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [managing, setManaging] = useState<AdminUser | null>(null);
  const [showDemo, setShowDemo] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get<AdminUser[]>('/admin/users');
      setUsers(res.data);
    } catch (err) {
      setError(apiErrorMessage(err, "Couldn't load users."));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const real = users?.filter((u) => !isDemoUser(u)) ?? [];
  const demo = users?.filter(isDemoUser) ?? [];
  const admins = real.filter((u) => u.role === 'admin').length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Admin"
        description="People, roles and passwords. Handle with care."
        actions={
          <Button onClick={() => setCreating(true)}>
            <UserPlus /> New user
          </Button>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Users" icon={Users} loading={!users && !error} value={<span className="tabular">{real.length}</span>} />
        <StatCard label="Admins" icon={Shield} loading={!users && !error} value={<span className="tabular">{admins}</span>} />
        <StatCard label="Demos" icon={FlaskConical} loading={!users && !error} value={<span className="tabular">{demo.length}</span>} />
      </div>

      <Card>
        <div className="flex flex-col gap-1">
          <CardTitle>Accounts</CardTitle>
          <CardDescription>Tap someone to change their role, reset a password or remove them.</CardDescription>
        </div>
        {error ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-text-2">{error}</p>
            <Button variant="secondary" size="sm" onClick={load}>
              <RotateCw /> Try again
            </Button>
          </div>
        ) : !users ? (
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : real.length === 0 ? (
          <EmptyState icon={Users} title="Nobody here yet" description="Create the first account and it shows up here." />
        ) : (
          <ul className="flex flex-col">
            {real.map((u) => (
              <UserRow key={u.id} user={u} isSelf={u.id === me?.id} onClick={() => setManaging(u)} />
            ))}
          </ul>
        )}

        {demo.length > 0 && (
          <div className="border-t border-border pt-3">
            <button
              type="button"
              onClick={() => setShowDemo((v) => !v)}
              aria-expanded={showDemo}
              className="flex h-11 w-full items-center gap-2 rounded-sm px-1 text-left text-sm text-text-2 outline-none hover:text-text focus-visible:ring-2 focus-visible:ring-ring"
            >
              <FlaskConical className="size-4 text-text-3" aria-hidden="true" />
              <span className="flex-1">
                {demo.length} demo {demo.length === 1 ? 'session' : 'sessions'} · they clean themselves up after 24h
              </span>
              <ChevronDown className={cn('size-4 text-text-3 transition-transform', showDemo && 'rotate-180')} aria-hidden="true" />
            </button>
            {showDemo && (
              <ul className="flex flex-col">
                {demo.map((u) => (
                  <UserRow key={u.id} user={u} isSelf={false} onClick={() => setManaging(u)} />
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>

      <CreateUserSheet open={creating} onOpenChange={setCreating} onCreated={load} />
      {managing && (
        <ManageUserSheet
          key={managing.id}
          user={managing}
          isSelf={managing.id === me?.id}
          onOpenChange={(o) => !o && setManaging(null)}
          onChanged={load}
        />
      )}
    </div>
  );
}
