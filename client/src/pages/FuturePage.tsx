import { lazy, Suspense, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ForecastTab } from '@/components/future/forecast/ForecastTab';
import { EMPTY_AFFORD, type AffordForm } from '@/components/future/forecast/types';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tip } from '@/components/ui/tip';

const CalendarTab = lazy(() => import('@/components/calendar/CalendarTab').then((m) => ({ default: m.CalendarTab })));
const FutureYouSection = lazy(() => import('@/components/future/FutureYouSection').then((m) => ({ default: m.FutureYouSection })));
const WishlistTab = lazy(() => import('@/components/wishlist/WishlistTab').then((m) => ({ default: m.WishlistTab })));

const TABS = [
  { value: 'forecast', label: 'Forecast' },
  { value: 'calendar', label: 'Calendar' },
  { value: 'you', label: 'Future you' },
  { value: 'wishlist', label: 'Wishlist' },
] as const;

const FOOTNOTE: Partial<Record<string, string>> = {
  forecast: 'An estimate, not a promise. Not financial advice.',
  you: 'Educational simulation. Not financial advice.',
};

/** "What's next, and can I afford it?" */
export default function FuturePage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  // What-if is part of Future you, with an address of its own.
  const tab = requested === 'what-if' ? 'you' : (TABS.find((t) => t.value === requested)?.value ?? 'forecast');
  // Kept here so a half-typed price survives switching tabs.
  const [afford, setAfford] = useState<AffordForm>(EMPTY_AFFORD);

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <PageHeader title="Future" description="What’s coming, what you can afford, and where today’s habits take you." />
      <Tabs value={tab} onValueChange={(v) => setParams(v === 'forecast' ? {} : { tab: v }, { replace: true })}>
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <Suspense fallback={<Skeleton className="h-96 w-full" aria-busy="true" />}>
          <TabsContent value="forecast" className="flex flex-col gap-4">
            <Tip id="future">Safe to spend already sets your bills aside until money comes in again.</Tip>
            <ForecastTab form={afford} onForm={(patch) => setAfford((s) => ({ ...s, ...patch }))} />
          </TabsContent>
          <TabsContent value="calendar">
            <CalendarTab />
          </TabsContent>
          <TabsContent value="you">
            <FutureYouSection />
          </TabsContent>
          <TabsContent value="wishlist">
            <WishlistTab />
          </TabsContent>
        </Suspense>
      </Tabs>
      {FOOTNOTE[tab] && <p className="text-center text-caption text-text-3">{FOOTNOTE[tab]}</p>}
    </div>
  );
}
