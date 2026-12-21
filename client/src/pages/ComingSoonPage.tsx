import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';

interface ComingSoonPageProps {
  title: string;
  eyebrow: string;
  icon: LucideIcon;
  pitch: string;
}

/** On-brand placeholder for features landing later this week. */
export default function ComingSoonPage({ title, eyebrow, icon, pitch }: ComingSoonPageProps) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={eyebrow} title={title} className="hidden lg:flex" />
      <EmptyState
        icon={icon}
        title="Coming this week"
        description={pitch}
        action={
          <Button variant="secondary" size="sm" asChild>
            <Link to="/">Back to Home</Link>
          </Button>
        }
      />
    </div>
  );
}
