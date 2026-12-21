import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center gap-3 rounded-lg border border-dashed border-border-strong px-6 py-10 text-center', className)}>
      {Icon && (
        <div className="grid size-12 place-items-center rounded-full bg-brand-tint text-brand-soft">
          <Icon className="size-5.5" strokeWidth={1.75} aria-hidden="true" />
        </div>
      )}
      <h3 className="font-display-tight text-xl text-text">{title}</h3>
      {description && <p className="max-w-sm text-sm leading-relaxed text-text-2">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
