import {
  Activity, ChartPie, House, Settings, ShieldCheck, Sparkles, Target, Users, Wallet, type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Page title in the mobile top bar (defaults to label). */
  title?: string;
  adminOnly?: boolean;
}

/** Bottom tab bar (mobile) and the first sidebar group (desktop). The Add FAB sits in the middle on mobile. */
export const PRIMARY_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: House },
  { to: '/activity', label: 'Activity', icon: Activity },
  { to: '/friends', label: 'Friends', icon: Users },
  { to: '/future', label: 'Future', icon: Sparkles, title: 'Future you' },
];

/** Profile sheet (mobile) and the second sidebar group (desktop). */
export const MORE_NAV: NavItem[] = [
  { to: '/budgets', label: 'Budgets', icon: Wallet },
  { to: '/goals', label: 'Goals', icon: Target, title: 'Goals & savings' },
  { to: '/reports', label: 'Reports', icon: ChartPie },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/admin', label: 'Admin', icon: ShieldCheck, adminOnly: true },
];

const EXTRA_TITLES: Record<string, string> = {
  '/import': 'Import a statement',
  '/snap': 'Snap & Track',
  '/notifications': 'Notifications',
};

export function titleForPath(pathname: string): string {
  if (EXTRA_TITLES[pathname]) return EXTRA_TITLES[pathname];
  const item = [...PRIMARY_NAV, ...MORE_NAV].find((n) => (n.to === '/' ? pathname === '/' : pathname.startsWith(n.to)));
  return item ? item.title ?? item.label : 'Vireo';
}
