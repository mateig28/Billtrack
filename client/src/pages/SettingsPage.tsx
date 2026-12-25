import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import { ProfileCard } from '@/components/settings/ProfileCard';
import { PersonalizeCard } from '@/components/settings/PersonalizeCard';
import { ImpulseGuardCard, LookCard } from '@/components/settings/PreferenceCards';
import { CategoriesCard } from '@/components/settings/CategoriesCard';
import { AccountCard } from '@/components/settings/AccountCard';
import { ProfileHandleCard } from '@/components/friends/ProfileHandleCard';
import { PaymentLinksCard } from '@/components/friends/PaymentLinksCard';
import { NotificationSettings } from '@/components/notifications/NotificationSettings';

export function SettingsPage() {
  const { user } = useAuth();
  const { hash } = useLocation();
  const ready = !!user;

  // Links like /settings#currency land on their card.
  useEffect(() => {
    if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [ready, hash]);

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
          <LookCard />
          <ProfileCard key={user.id} user={user} />
          <ProfileHandleCard />
          <PaymentLinksCard />
          <NotificationSettings />
          <div className="grid items-start gap-6 md:grid-cols-2">
            <PersonalizeCard user={user} />
            <ImpulseGuardCard key={user.id} />
          </div>
          <CategoriesCard />
          <AccountCard user={user} />
        </>
      )}
    </div>
  );
}
