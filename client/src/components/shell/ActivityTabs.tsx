import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { tabClass, tabsListClass } from '@/components/ui/tabs';

const TABS = [
  { label: 'History', to: '/activity' },
  { label: 'Reports', to: '/reports' },
  { label: 'Budgets', to: '/budgets' },
  { label: 'Repeating', to: '/activity?tab=recurring' },
];

/** "Where did it go?" in four views. Links rather than tabs, because each view is a page with its own address. */
export function ActivityTabs() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const current = pathname !== '/activity' ? pathname : params.get('tab') ? '/activity?tab=recurring' : '/activity';
  return (
    <nav aria-label="Activity" className={tabsListClass}>
      {TABS.map((t) => (
        <Link key={t.to} to={t.to} aria-current={t.to === current ? 'page' : undefined} data-state={t.to === current ? 'active' : 'inactive'} className={tabClass}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
