import { Activity, FileUp, House, Settings, ShieldCheck, Sparkles, Target, Users, type LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
  /** Pages that belong to this section but have their own address. */
  also?: string[];
}

/** One section per question: what do I have, where did it go, who owes who, what's next, what am I building. */
export const PRIMARY_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: House },
  { to: '/activity', label: 'Activity', icon: Activity, also: ['/reports', '/budgets'] },
  { to: '/friends', label: 'Friends', icon: Users },
  { to: '/future', label: 'Future', icon: Sparkles },
  { to: '/goals', label: 'Goals', icon: Target },
];

/** The menu behind the avatar (mobile) and the second sidebar group (desktop). */
export const MORE_NAV: NavItem[] = [
  { to: '/import', label: 'Import a statement', icon: FileUp },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/admin', label: 'Admin', icon: ShieldCheck, adminOnly: true },
];

const TITLES: Record<string, string> = {
  '/reports': 'Reports',
  '/budgets': 'Budgets',
  '/snap': 'Snap a receipt',
  '/notifications': 'Notifications',
};

const isUnder = (pathname: string, to: string) => (to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`));

export const isActive = (item: NavItem, pathname: string) => [item.to, ...(item.also ?? [])].some((to) => isUnder(pathname, to));

export function titleForPath(pathname: string): string {
  return TITLES[pathname] ?? [...PRIMARY_NAV, ...MORE_NAV].find((n) => isUnder(pathname, n.to))?.label ?? 'Vireo';
}
