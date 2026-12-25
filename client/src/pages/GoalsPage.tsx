import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { GoalsTab } from '@/components/goals/GoalsTab';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tip } from '@/components/ui/tip';

const ChallengesTab = lazy(() => import('@/components/challenges/ChallengesTab').then((m) => ({ default: m.ChallengesTab })));
const AutoSaveTab = lazy(() => import('@/components/autosave/AutoSaveTab').then((m) => ({ default: m.AutoSaveTab })));

/** "What am I building?": goals, the challenges that build the habit, and rules that save on their own. */
export function GoalsPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const tab = requested === 'challenges' || requested === 'autosave' ? requested : 'goals';
  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <PageHeader title="Goals" description="Pick what you’re saving for, then let habits do the work." />
      <Tabs value={tab} onValueChange={(v) => setParams(v === 'goals' ? {} : { tab: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="goals">Goals</TabsTrigger>
          <TabsTrigger value="challenges">Challenges</TabsTrigger>
          <TabsTrigger value="autosave">Auto-save</TabsTrigger>
        </TabsList>
        <Suspense fallback={<Skeleton className="h-96 w-full" aria-busy="true" />}>
          <TabsContent value="goals" className="flex flex-col gap-4">
            <Tip id="goals">Your top goal fills up first. Use the arrows to change the order.</Tip>
            <GoalsTab />
          </TabsContent>
          <TabsContent value="challenges">
            <ChallengesTab />
          </TabsContent>
          <TabsContent value="autosave">
            <AutoSaveTab />
          </TabsContent>
        </Suspense>
      </Tabs>
    </div>
  );
}
