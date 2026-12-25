import { Suspense, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { LogOut, Plus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Logo } from '@/components/ui/logo';
import { Avatar } from '@/components/ui/avatar';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { isActive, MORE_NAV, PRIMARY_NAV, titleForPath, type NavItem } from './shell/nav';
import { lazySheet } from '@/lib/lazy-sheet';
import { preloadPage } from '@/pages/routes';
import { DemoBanner } from './shell/DemoBanner';
import { RouteError } from './RouteError';
import { ChatProvider } from './future/chat/ChatProvider';
import { useWishlistBadge } from './wishlist/useWishlistBadge';
import { useFriendsBadge } from './friends/useFriendsBadge';
import { NotificationBell } from './notifications/NotificationBell';
import { SPEAK_EVENT } from '@/lib/events';

const AddSheet = lazySheet(() => import('./shell/AddSheet').then((m) => m.AddSheet));
const ProfileSheet = lazySheet(() => import('./shell/ProfileSheet').then((m) => m.ProfileSheet));
const VoiceSheet = lazySheet(() => import('./voice/VoiceSheet').then((m) => m.VoiceSheet));

/** Holding the + button goes straight to "Speak it". */
function useLongPress(onLong: () => void, onShort: () => void) {
  const timer = useRef<number | undefined>(undefined);
  const fired = useRef(false);
  const cancel = () => window.clearTimeout(timer.current);
  return {
    onPointerDown: () => {
      fired.current = false;
      timer.current = window.setTimeout(() => {
        fired.current = true;
        onLong();
      }, 500);
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
    onClick: () => {
      if (!fired.current) onShort();
      fired.current = false;
    },
  };
}

function PageFallback() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

/** Count of things waiting for a decision, read out after the link's name. */
function NavBadge({ count, className }: { count: number; className?: string }) {
  if (!count) return null;
  return (
    <span className={cn('grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-xs font-semibold tabular text-on-brand', className)}>
      <span aria-hidden="true">{count > 9 ? '9+' : count}</span>
      <span className="sr-only">, {count} waiting for you</span>
    </span>
  );
}

/** Fetches a section's code as soon as a finger or pointer lands on its link. */
const warmUp = (item: NavItem) => ({ onPointerEnter: () => preloadPage(item.to), onPointerDown: () => preloadPage(item.to), onFocus: () => preloadPage(item.to) });

function SidebarLink({ item, badge = 0 }: { item: NavItem; badge?: number }) {
  const Icon = item.icon;
  const active = isActive(item, useLocation().pathname);
  return (
    <Link
      to={item.to}
      aria-current={active ? 'page' : undefined}
      {...warmUp(item)}
      className={cn(
        'flex h-11 items-center gap-3 rounded-md px-3 text-sm font-medium outline-none transition-colors duration-(--dur-fast) ease-vireo focus-visible:ring-2 focus-visible:ring-ring',
        active ? 'bg-brand-tint text-brand-soft' : 'text-text-2 hover:bg-surface-3 hover:text-text',
      )}
    >
      <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
      {item.label}
      <NavBadge count={badge} className="ml-auto" />
    </Link>
  );
}

function TabLink({ item, badge = 0 }: { item: NavItem; badge?: number }) {
  const Icon = item.icon;
  const active = isActive(item, useLocation().pathname);
  return (
    <Link
      to={item.to}
      aria-current={active ? 'page' : undefined}
      {...warmUp(item)}
      className={cn(
        'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-md text-xs font-medium outline-none transition-colors duration-(--dur-fast) focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
        active ? 'text-brand-soft' : 'text-text-3 hover:text-text-2',
      )}
    >
      <Icon className="size-5.5" strokeWidth={1.75} aria-hidden="true" />
      <span className="truncate">{item.label}</span>
      <NavBadge count={badge} className="absolute top-1.5 left-1/2 ml-1.5" />
    </Link>
  );
}

/** App shell: sidebar on desktop (≥1024px); top bar, bottom tabs and a floating Add button below that. */
/** Screens where the floating button would sit on top of a form. */
const NO_ADD = ['/settings', '/import', '/snap', '/admin'];

export function Layout() {
  const { user, isAdmin, logout } = useAuth();
  const { pathname } = useLocation();
  const [addOpen, setAddOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const fab = useLongPress(
    () => setVoiceOpen(true),
    () => setAddOpen(true),
  );

  useEffect(() => {
    const speak = () => {
      setAddOpen(false);
      setVoiceOpen(true);
    };
    window.addEventListener(SPEAK_EVENT, speak);
    return () => window.removeEventListener(SPEAK_EVENT, speak);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  const readyWishes = useWishlistBadge();
  const friendsBadge = useFriendsBadge();
  const badgeFor = (item: NavItem) => (item.to === '/future' ? readyWishes : item.to === '/friends' ? friendsBadge : 0);
  const moreItems = MORE_NAV.filter((n) => !n.adminOnly || isAdmin);

  return (
    <ChatProvider>
      <div className="vireo-shell min-h-dvh bg-bg text-text">
        <a
          href="#main"
          className="sr-only z-50 rounded-md bg-brand px-4 py-3 text-sm font-semibold text-on-brand focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>

        {/* Desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-(--sidebar-w) flex-col border-r border-border bg-surface lg:flex">
          <div className="flex h-20 items-center justify-between pr-4 pl-6">
            <NavLink to="/" aria-label="Vireo home">
              <Logo variant="lockup" className="h-8" />
            </NavLink>
            <NotificationBell />
          </div>
          <div className="px-4">
            <Button block onClick={() => setAddOpen(true)}>
              <Plus /> Add
            </Button>
          </div>
          <nav aria-label="Main" className="mt-5 flex flex-1 flex-col gap-1 overflow-y-auto px-3">
            {PRIMARY_NAV.map((item) => (
              <SidebarLink key={item.to} item={item} badge={badgeFor(item)} />
            ))}
            <div className="label-caps mt-5 mb-1.5 px-3">More</div>
            {moreItems.map((item) => (
              <SidebarLink key={item.to} item={item} />
            ))}
          </nav>
          <div className="flex flex-col gap-1 border-t border-border p-3">
            <ThemeToggle withLabel />
            <div className="flex items-center gap-3 rounded-md px-3 py-2">
              <Avatar name={user?.displayName || user?.username || '?'} size="sm" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-text">{user?.displayName || user?.username}</span>
              <button
                type="button"
                onClick={() => logout()}
                aria-label="Log out"
                className="grid size-9 place-items-center rounded-sm text-text-3 outline-none hover:bg-surface-3 hover:text-text focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LogOut className="size-4.5" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        </aside>

        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex h-(--topbar-h) items-center gap-3 border-b border-border bg-bg/85 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-md lg:hidden">
          <NavLink to="/" aria-label="Vireo home" className="grid size-11 shrink-0 place-items-center">
            <Logo variant="mark" className="h-7" />
          </NavLink>
          <h1 className="min-w-0 flex-1 truncate text-base font-semibold text-text">{titleForPath(pathname)}</h1>
          <NotificationBell />
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label="Open menu"
            className="-mr-1.5 grid size-11 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Avatar name={user?.displayName || user?.username || '?'} size="sm" />
          </button>
        </header>

        {/* Page */}
        <main id="main" tabIndex={-1} className="outline-none lg:pl-(--sidebar-w)">
          <div className="mx-auto w-full max-w-5xl px-4 pt-5 pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+6rem)] md:px-6 lg:px-10 lg:pt-10 lg:pb-16">
            <DemoBanner />
            <RouteError resetKey={pathname}>
              <Suspense fallback={<PageFallback />}>
                <Outlet />
              </Suspense>
            </RouteError>
          </div>
        </main>

        {/* Tap to add, hold to speak. Out of the way on screens that are all form. */}
        {!NO_ADD.includes(pathname) && (
          <button
            type="button"
            {...fab}
            aria-label="Add"
            title="Tap to add, hold to speak"
            className="fixed right-4 bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+0.75rem)] z-30 grid size-14 touch-none select-none place-items-center rounded-full bg-brand text-on-brand shadow-float outline-none transition-transform duration-(--dur-fast) ease-vireo hover:bg-brand-strong active:scale-95 focus-visible:ring-4 focus-visible:ring-brand-soft lg:hidden"
          >
            <Plus className="size-6" strokeWidth={2} aria-hidden="true" />
        </button>
        )}

        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
        >
          <div className="mx-auto flex h-(--tabbar-h) max-w-lg items-stretch px-1">
            {PRIMARY_NAV.map((item) => (
              <TabLink key={item.to} item={item} badge={badgeFor(item)} />
            ))}
          </div>
        </nav>

        <AddSheet open={addOpen} onOpenChange={setAddOpen} />
        <VoiceSheet open={voiceOpen} onOpenChange={setVoiceOpen} />
        <ProfileSheet open={profileOpen} onOpenChange={setProfileOpen} />
      </div>
    </ChatProvider>
  );
}
