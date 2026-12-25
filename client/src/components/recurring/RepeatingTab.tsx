import { useSearchParams } from 'react-router-dom';
import { Segmented } from '@/components/ui/segmented';
import { AllRepeating } from './AllRepeating';
import { Subscriptions } from './Subscriptions';

type View = 'recurring' | 'subscriptions';

/** Activity → Repeating: everything on autopilot, or just the subscriptions and what they really cost. */
export function RepeatingTab() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get('tab') === 'subscriptions' ? 'subscriptions' : 'recurring';
  return (
    <div className="flex flex-col gap-4">
      <Segmented
        label="Show"
        value={view}
        onChange={(tab) => setParams({ tab }, { replace: true })}
        options={[
          { value: 'recurring', label: 'Everything' },
          { value: 'subscriptions', label: 'Subscriptions' },
        ]}
        block
        className="sm:max-w-sm"
      />
      {view === 'subscriptions' ? <Subscriptions /> : <AllRepeating />}
    </div>
  );
}
