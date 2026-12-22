import { DropdownMenu } from 'radix-ui';
import { CheckCircle2, MoreVertical, Pencil, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface RowMenuProps {
  label: string;
  onEdit: () => void;
  onDelete: () => void;
  onComplete?: () => void;
}

const itemClass =
  'flex h-11 cursor-pointer items-center gap-2.5 rounded-sm px-2.5 text-sm text-text outline-none select-none data-highlighted:bg-surface-3 [&_svg]:size-4 [&_svg]:text-text-2';

/** Kebab menu for a transaction row: Mark as done (planned only) · Edit · Delete. */
export function RowMenu({ label, onEdit, onDelete, onComplete }: RowMenuProps) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={`More actions for ${label}`}
        className="grid size-11 shrink-0 place-items-center rounded-sm text-text-3 outline-none transition-colors hover:bg-surface-3 hover:text-text focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-surface-3 data-[state=open]:text-text"
      >
        <MoreVertical className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="z-50 min-w-44 rounded-md border border-border bg-surface p-1 text-text shadow-float data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
        >
          {onComplete && (
            <DropdownMenu.Item className={itemClass} onSelect={onComplete}>
              <CheckCircle2 strokeWidth={1.75} aria-hidden="true" /> Mark as done
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item className={itemClass} onSelect={onEdit}>
            <Pencil strokeWidth={1.75} aria-hidden="true" /> Edit
          </DropdownMenu.Item>
          <DropdownMenu.Item className={cn(itemClass, 'text-negative [&_svg]:text-negative')} onSelect={onDelete}>
            <Trash2 strokeWidth={1.75} aria-hidden="true" /> Delete
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
