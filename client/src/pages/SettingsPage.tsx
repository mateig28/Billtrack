import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import { ProfileCard } from '@/components/settings/ProfileCard';
import { PersonalizeCard } from '@/components/settings/PersonalizeCard';
import { AppearanceCard, ImpulseGuardCard } from '@/components/settings/PreferenceCards';
import { CategoriesCard } from '@/components/settings/CategoriesCard';
import { AccountCard } from '@/components/settings/AccountCard';
import { ProfileHandleCard } from '@/components/friends/ProfileHandleCard';
import { PaymentLinksCard } from '@/components/friends/PaymentLinksCard';
import { NotificationSettings } from '@/components/notifications/NotificationSettings';
import { BadgeShelf } from '@/components/challenges/BadgeShelf';

export function SettingsPage() {
  const { user } = useAuth();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description="Make Vireo yours." />
      {!user ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-96 w-full rounded-lg" />
          <Skeleton className="h-32 w-full rounded-lg" />
        </div>
      ) : (
        <>
          <ProfileCard key={user.id} user={user} />
          <PersonalizeCard user={user} />
          <ProfileHandleCard />
          <PaymentLinksCard />
          <NotificationSettings />
          <BadgeShelf />
          <div className="grid gap-6 md:grid-cols-2">
            <AppearanceCard />
            <ImpulseGuardCard key={user.id} />
          </div>
          <CategoriesCard />
          <AccountCard user={user} />
        </>
      )}
    </div>
  );
}
