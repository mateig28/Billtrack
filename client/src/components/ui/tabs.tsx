import * as React from 'react';
import { Tabs as TabsPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn('flex flex-col gap-4', className)} {...props} />;
}

/** Shared by tabs and by links that look like tabs (see ActivityTabs). */
export const tabsListClass = 'flex w-full items-center gap-5 overflow-x-auto border-b border-border [scrollbar-width:none]';
export const tabClass =
  '-mb-px inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-t-sm border-b-2 border-transparent text-sm font-medium text-text-3 outline-none transition-colors duration-(--dur-fast) ease-vireo hover:text-text-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-[state=active]:border-brand-soft data-[state=active]:text-text [&_svg]:size-4';

/** Underline-style tabs (page sections). For compact toggles use <Segmented>. */
function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(tabsListClass, className)}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(tabClass, className)}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content data-slot="tabs-content" className={cn('outline-none', className)} {...props} />;
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
