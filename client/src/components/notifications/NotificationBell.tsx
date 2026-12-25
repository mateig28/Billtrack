import { Bell } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useUnread } from './store';

/** The inbox button, with how many things are unread. */
export function NotificationBell({ className }: { className?: string }) {
  const unread = useUnread();
  return (
    <NavLink
      to="/notifications"
      aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      className={({ isActive }) =>
        cn(
          'relative grid size-11 shrink-0 place-items-center rounded-full outline-none transition-colors duration-(--dur-fast) ease-vireo hover:bg-surface-3 hover:text-text focus-visible:ring-2 focus-visible:ring-ring',
          isActive ? 'text-brand-soft' : 'text-text-2',
          className,
        )
      }
    >
      <Bell className="size-5.5" strokeWidth={1.75} aria-hidden="true" />
      {unread > 0 && (
        <span aria-hidden="true" className="absolute top-1 right-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-brand px-1 text-xs font-semibold leading-none tabular text-on-brand">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </NavLink>
  );
}
