import { cn } from '@/lib/utils';
import { Money } from '@/components/ui/money';
import { HomeCard } from './HomeCard';
import type { HomeData } from './useHomeData';

/** What you're owed and what you owe. Not there until there's something to say. */
export function FriendsCard({ friends }: { friends: HomeData['friends'] }) {
  if (friends.status !== 'ok' || (!friends.data.owedToYou && !friends.data.youOwe)) return null;
  const { owedToYou, youOwe } = friends.data;
  return (
    <HomeCard title="With friends" link={{ to: '/friends', label: 'Settle up' }} className="gap-2">
      <dl className="grid grid-cols-2 gap-3">
        <div className="flex flex-col">
          <dt className="text-caption text-text-3">You’re owed</dt>
          <dd>
            <Money amount={owedToYou} className={cn('text-xl font-semibold', owedToYou > 0 ? 'text-positive' : 'text-text')} />
          </dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-caption text-text-3">You owe</dt>
          <dd>
            <Money amount={youOwe} className={cn('text-xl font-semibold', youOwe > 0 ? 'text-caution' : 'text-text')} />
          </dd>
        </div>
      </dl>
    </HomeCard>
  );
}
