import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from './skeleton';

interface StatCardProps {
  label: string;
  value: ReactNode;
  icon?: LucideIcon;
  hint?: ReactNode;
  loading?: boolean;
  className?: string;
}

export function StatCard({ label, value, icon: Icon, hint, loading, className }: StatCardProps) {
  return (
    <div className={cn('flex flex-col gap-2 rounded-lg border border-border bg-surface p-4', className)}>
      <div className="flex items-center gap-1.5">
        {Icon && <Icon className="size-3.5 text-text-3" strokeWidth={1.75} aria-hidden="true" />}
        <span className="label-caps">{label}</span>
      </div>
      {loading ? <Skeleton className="h-7 w-24" /> : <div className="text-xl font-semibold leading-none text-text">{value}</div>}
      {hint && !loading && <div className="text-caption text-text-3">{hint}</div>}
    </div>
  );
}
