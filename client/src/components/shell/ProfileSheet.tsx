import { Link, NavLink } from 'react-router-dom';
import { ChevronRight, Coins, LogOut } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { Avatar } from '@/components/ui/avatar';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';
import { MORE_NAV } from './nav';

/** Mobile "more" menu opened from the avatar: secondary pages, theme and log out. */
export function ProfileSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { user, isAdmin, logout } = useAuth();
  const items = MORE_NAV.filter((n) => !n.adminOnly || isAdmin);

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Your space" hideTitle>
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <Avatar name={user?.displayName || user?.username || '?'} size="lg" />
          <div className="flex flex-col">
            <span className="font-display-tight text-xl text-text">{user?.displayName || user?.username}</span>
            <span className="text-caption text-text-3">{isAdmin ? 'Admin' : 'Member'}</span>
          </div>
        </div>

        <nav aria-label="More" className="flex flex-col overflow-hidden rounded-lg border border-border">
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => onOpenChange(false)}
              className={({ isActive }) =>
                cn(
                  'flex h-13 items-center gap-3 border-b border-border px-4 text-sm font-medium outline-none last:border-b-0 hover:bg-surface-3 focus-visible:bg-surface-3',
                  isActive ? 'bg-brand-tint text-brand-soft' : 'text-text',
                )
              }
            >
              <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
              <span className="flex-1">{label}</span>
              <ChevronRight className="size-4 text-text-3" aria-hidden="true" />
            </NavLink>
          ))}
        </nav>

        <div className="flex flex-col gap-2">
          <Link
            to="/settings#currency"
            onClick={() => onOpenChange(false)}
            className="flex h-11 items-center gap-3 rounded-md border border-border px-4 text-sm font-medium text-text outline-none hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Coins className="size-5" strokeWidth={1.75} aria-hidden="true" />
            <span className="flex-1">Currency</span>
            <span className="text-text-3">{user?.currency}</span>
          </Link>
          <ThemeToggle withLabel className="border border-border" />
          <Button variant="ghost" block className="justify-start" onClick={() => logout()}>
            <LogOut /> Log out
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
