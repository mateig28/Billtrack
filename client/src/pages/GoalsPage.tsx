import { useSearchParams } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AutoSaveTab } from '@/components/autosave/AutoSaveTab';
import { ChallengesTab } from '@/components/challenges/ChallengesTab';
import { SavingsPage } from './SavingsPage';

/** Goals, challenges and auto-save, side by side. */
export function GoalsPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const tab = requested === 'challenges' || requested === 'autosave' ? requested : 'goals';
  return (
    <Tabs value={tab} onValueChange={(v) => setParams(v === 'goals' ? {} : { tab: v }, { replace: true })}>
      <TabsList>
        <TabsTrigger value="goals">Goals</TabsTrigger>
        <TabsTrigger value="challenges">Challenges</TabsTrigger>
        <TabsTrigger value="autosave">Auto-save</TabsTrigger>
      </TabsList>
      <TabsContent value="goals">
        <SavingsPage />
      </TabsContent>
      <TabsContent value="challenges">
        <ChallengesTab />
      </TabsContent>
      <TabsContent value="autosave">
        <AutoSaveTab />
      </TabsContent>
    </Tabs>
  );
}
