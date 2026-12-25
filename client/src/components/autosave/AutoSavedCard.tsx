import { useCallback, useEffect, useState } from 'react';
import { HomeCard } from '@/components/home/HomeCard';
import { Money } from '@/components/ui/money';
import api from '@/lib/api';
import { DATA_CHANGED_EVENT } from '@/lib/events';

interface Summary {
  applied: number;
  rules: number;
  active: number;
  monthTotal: number;
}

/** "Auto-saved this month" on Home. Nothing at all without rules, or if it can't load. */
export function AutoSavedCard() {
  const [data, setData] = useState<Summary | null>(null);
  const load = useCallback(() => {
    api
      .get<Summary>('/autosave/summary')
      .then((res) => {
        setData(res.data);
        // The check applies whatever is due, so the other cards need to catch up.
        if (res.data.applied) window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    load();
    window.addEventListener(DATA_CHANGED_EVENT, load);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, load);
  }, [load]);

  if (!data?.rules) return null;
  return (
    <HomeCard title="Auto-saved this month" link={{ to: '/goals?tab=autosave', label: 'Rules' }}>
      <div className="flex flex-col gap-1">
        <Money amount={data.monthTotal} kind="savings" display className="text-3xl" />
        <p className="text-caption text-text-3">
          {data.active ? `${data.active} ${data.active === 1 ? 'rule' : 'rules'} on duty` : 'All rules are paused'}
          {data.monthTotal > 0 ? ' · move it in your bank app too' : ''}
        </p>
      </div>
    </HomeCard>
  );
}
