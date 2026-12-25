import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { FutureYouTab, INITIAL_FUTURE_YOU, type FutureYouState } from './FutureYouTab';
import { useFutureOverview } from './useFutureOverview';
import { INITIAL_WHAT_IF, WhatIfTab, type WhatIfState } from './WhatIfTab';

/** Future → Future you: meet yourself at 30, or try "what if I saved a bit more". */
export function FutureYouSection() {
  const [params, setParams] = useSearchParams();
  const view = params.get('tab') === 'what-if' ? 'what-if' : 'you';
  const { data, error, loading, reload, setGoalDeadline } = useFutureOverview();
  // Kept here so choices survive switching views.
  const [futureYou, setFutureYou] = useState<FutureYouState>(INITIAL_FUTURE_YOU);
  const [whatIf, setWhatIf] = useState<WhatIfState>(INITIAL_WHAT_IF);

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <Segmented
        label="View"
        value={view}
        onChange={(tab) => setParams({ tab }, { replace: true })}
        options={[
          { value: 'you', label: 'Meet future you' },
          { value: 'what-if', label: 'What if…' },
        ]}
        block
        className="sm:max-w-sm"
      />
      {loading ? (
        <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading your future">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-10 w-full max-w-md" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      ) : !data ? (
        <EmptyState
          icon={AlertTriangle}
          title="The crystal ball fogged up"
          description={error}
          action={
            <Button variant="secondary" onClick={reload}>
              Try again
            </Button>
          }
        />
      ) : view === 'you' ? (
        <FutureYouTab overview={data} state={futureYou} onChange={(patch) => setFutureYou((s) => ({ ...s, ...patch }))} />
      ) : (
        <WhatIfTab overview={data} state={whatIf} onChange={(patch) => setWhatIf((s) => ({ ...s, ...patch }))} onGoalPlanned={setGoalDeadline} />
      )}
    </div>
  );
}
