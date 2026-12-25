import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: string;
  eyebrow?: string;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/**
 * Title, one line about the page, and its main actions.
 * On phones the top bar already shows the title, so only the actions stay, sharing the row.
 */
export function PageHeader({ title, eyebrow, description, actions, className }: PageHeaderProps) {
  return (
    <header className={cn('items-end justify-between gap-4 lg:flex lg:flex-wrap', actions ? 'flex' : 'hidden', className)}>
      <div className="hidden min-w-0 flex-col gap-1.5 lg:flex">
        {eyebrow && <span className="label-caps">{eyebrow}</span>}
        <h1 className="font-display-tight text-2xl leading-tight text-text lg:text-3xl">{title}</h1>
        {description && <p className="max-w-prose text-sm text-text-2">{description}</p>}
      </div>
      {actions && <div className="flex w-full items-center gap-2 max-sm:[&>*]:flex-1 lg:w-auto lg:shrink-0">{actions}</div>}
    </header>
  );
}
