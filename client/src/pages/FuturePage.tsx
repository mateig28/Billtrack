import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FutureYouTab, INITIAL_FUTURE_YOU, type FutureYouState } from '@/components/future/FutureYouTab';
import { useFutureOverview } from '@/components/future/useFutureOverview';
import { INITIAL_WHAT_IF, WhatIfTab, type WhatIfState } from '@/components/future/WhatIfTab';
import WishlistPage from '@/pages/WishlistPage';
import { ForecastTab } from '@/components/future/forecast/ForecastTab';
import { EMPTY_AFFORD, type AffordForm } from '@/components/future/forecast/types';

export default function FuturePage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const tab = requested === 'what-if' || requested === 'forecast' || requested === 'wishlist' ? requested : 'you';
  const { data, error, loading, reload, setGoalDeadline } = useFutureOverview();
  // Kept here so choices survive switching tabs.
  const [futureYou, setFutureYou] = useState<FutureYouState>(INITIAL_FUTURE_YOU);
  const [whatIf, setWhatIf] = useState<WhatIfState>(INITIAL_WHAT_IF);
  const [afford, setAfford] = useState<AffordForm>(EMPTY_AFFORD);

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <PageHeader eyebrow="Look ahead" title="Future you" description="See where today’s habits take you, then change the ending." className="hidden lg:flex" />

      <Tabs value={tab} onValueChange={(v) => setParams(v === 'you' ? {} : { tab: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="you">Future You</TabsTrigger>
          <TabsTrigger value="what-if">What-if</TabsTrigger>
          <TabsTrigger value="forecast">Forecast</TabsTrigger>
          <TabsTrigger value="wishlist">Wishlist</TabsTrigger>
        </TabsList>

        <TabsContent value="forecast">
          <ForecastTab form={afford} onForm={(patch) => setAfford((s) => ({ ...s, ...patch }))} />
        </TabsContent>

        <TabsContent value="wishlist">
          <WishlistPage embedded />
        </TabsContent>

        {/* Every tab keeps its panel, so the tab buttons always point at something. */}
        {tab === 'forecast' || tab === 'wishlist' ? null : loading ? (
          <TabsContent value={tab}>
            <FutureSkeleton />
          </TabsContent>
        ) : !data ? (
          <TabsContent value={tab}>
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
          </TabsContent>
        ) : (
          <>
            <TabsContent value="you">
              <FutureYouTab overview={data} state={futureYou} onChange={(patch) => setFutureYou((s) => ({ ...s, ...patch }))} />
            </TabsContent>
            <TabsContent value="what-if">
              <WhatIfTab overview={data} state={whatIf} onChange={(patch) => setWhatIf((s) => ({ ...s, ...patch }))} onGoalPlanned={setGoalDeadline} />
            </TabsContent>
          </>
        )}
      </Tabs>

      {tab !== 'wishlist' && <p className="text-center text-caption text-text-3">{tab === 'forecast' ? 'An estimate, not a promise. Not financial advice.' : 'Educational simulation. Not financial advice.'}</p>}
    </div>
  );
}

function FutureSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading your future">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-10 w-full max-w-md" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-36 w-full" />
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
