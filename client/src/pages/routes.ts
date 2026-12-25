/** Every signed-in page's code, in one place: the router loads it on arrival, links warm it up on hover or touch. */
export const PAGES = {
  '/': () => import('./DashboardPage').then((m) => ({ default: m.DashboardPage })),
  '/activity': () => import('./ActivityPage').then((m) => ({ default: m.ActivityPage })),
  '/reports': () => import('./ReportsPage').then((m) => ({ default: m.ReportsPage })),
  '/budgets': () => import('./BudgetsPage').then((m) => ({ default: m.BudgetsPage })),
  '/friends': () => import('../components/friends/FriendsPage').then((m) => ({ default: m.FriendsPage })),
  '/future': () => import('./FuturePage'),
  '/goals': () => import('./GoalsPage').then((m) => ({ default: m.GoalsPage })),
  '/import': () => import('./ImportPage'),
  '/snap': () => import('./SnapPage'),
  '/notifications': () => import('../components/notifications/InboxPage').then((m) => ({ default: m.InboxPage })),
  '/settings': () => import('./SettingsPage').then((m) => ({ default: m.SettingsPage })),
  '/admin': () => import('./AdminPage').then((m) => ({ default: m.AdminPage })),
};

/** Safe to call often: the browser keeps what it already has. If it fails, the route asks again and shows its own error. */
export function preloadPage(path: string) {
  void PAGES[path as keyof typeof PAGES]?.().catch(() => undefined);
}
