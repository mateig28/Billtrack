import { Navigate, useSearchParams } from 'react-router-dom';
import { HistoryTab } from '@/components/activity/HistoryTab';
import { RepeatingTab } from '@/components/recurring/RepeatingTab';
import { ActivityTabs } from '@/components/shell/ActivityTabs';
import { PageHeader } from '@/components/ui/page-header';
import { Tip } from '@/components/ui/tip';

/** "Where did it go?": every transaction, and what repeats. Reports and Budgets are the other two tabs. */
export function ActivityPage() {
  const [params] = useSearchParams();
  const tab = params.get('tab');

  // The calendar used to live here; older notifications still point at it.
  if (tab === 'calendar') return <Navigate to="/future?tab=calendar" replace />;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Activity" description="Every money move, sorted and searchable." />
      <ActivityTabs />
      <Tip id="activity">On your phone, hold + and talk. “Coffee 3.50 with Mara” is enough.</Tip>
      {tab === 'recurring' || tab === 'subscriptions' ? <RepeatingTab /> : <HistoryTab />}
    </div>
  );
}
