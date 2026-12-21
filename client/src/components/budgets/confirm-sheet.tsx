import type { ReactNode } from 'react';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';

interface ConfirmSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** danger = destructive red outline; primary = brand fill */
  tone?: 'danger' | 'primary';
  loading?: boolean;
  onConfirm: () => void;
}

/** Small "are you sure?" sheet: drawer on phones, dialog from 768px. */
export function ConfirmSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel = 'Keep it',
  tone = 'danger',
  loading,
  onConfirm,
}: ConfirmSheetProps) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" className="flex-1" onClick={() => onOpenChange(false)} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} className="flex-1" onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Sheet>
  );
}
