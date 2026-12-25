import * as React from 'react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { Drawer as DrawerPrimitive } from 'vaul';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useIsTabletUp } from '@/hooks/use-media-query';

const closeClass =
  'absolute z-10 inline-flex size-11 items-center justify-center rounded-md text-text-3 outline-none transition-colors hover:bg-surface-3 hover:text-text focus-visible:ring-2 focus-visible:ring-ring';

interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Visually hide the title (still read by screen readers). */
  hideTitle?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

/**
 * Bottom sheet on phones (swipe to dismiss), centered modal from 768px up.
 */
export function Sheet({ open, onOpenChange, title, description, hideTitle, children, footer, className }: SheetProps) {
  const isTabletUp = useIsTabletUp();

  const header = (Title: typeof DialogPrimitive.Title, Description: typeof DialogPrimitive.Description) => (
    <div className={cn('flex flex-col gap-1 pr-10', hideTitle && 'sr-only')}>
      <Title className="font-display-tight text-xl leading-tight text-text">{title}</Title>
      {description ? (
        <Description className="text-sm text-text-2">{description}</Description>
      ) : (
        <Description className="sr-only">{title}</Description>
      )}
    </div>
  );

  if (isTabletUp) {
    return (
      <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay backdrop-blur-xs data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
          <DialogPrimitive.Content
            className={cn(
              'fixed top-1/2 left-1/2 z-50 flex max-h-[85vh] w-full max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col gap-5 rounded-xl border border-border bg-surface p-6 text-text shadow-float outline-none duration-(--dur) data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-97 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-97',
              className,
            )}
          >
            {header(DialogPrimitive.Title, DialogPrimitive.Description)}
            <div className="-mx-1 flex-1 overflow-y-auto px-1">{children}</div>
            {footer && <div className="flex gap-2">{footer}</div>}
            <DialogPrimitive.Close
              className={cn(closeClass, 'top-3 right-3')}
              aria-label="Close"
            >
              <X className="size-5" strokeWidth={1.75} />
            </DialogPrimitive.Close>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    );
  }

  return (
    <DrawerPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DrawerPrimitive.Portal>
        <DrawerPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay" />
        <DrawerPrimitive.Content
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-xl border-t border-border bg-surface text-text shadow-float outline-none',
            className,
          )}
        >
          <div className="mx-auto mt-2.5 mb-1 h-1.5 w-10 shrink-0 rounded-full bg-border-strong" aria-hidden="true" />
          <DrawerPrimitive.Close className={cn(closeClass, 'top-3 right-3')} aria-label="Close">
            <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
          </DrawerPrimitive.Close>
          <div className="flex flex-col gap-5 overflow-y-auto px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            {header(DrawerPrimitive.Title, DrawerPrimitive.Description)}
            <div>{children}</div>
            {footer && <div className="flex gap-2">{footer}</div>}
          </div>
        </DrawerPrimitive.Content>
      </DrawerPrimitive.Portal>
    </DrawerPrimitive.Root>
  );
}
