import { Camera, FileUp, PenLine, type LucideIcon } from 'lucide-react';

/** The three ways to add money. loggingOrder() decides which comes first. */
export const LOG_WAYS: Record<'manual' | 'snap' | 'import', { icon: LucideIcon; label: string; short: string; hint: string; to?: string }> = {
  manual: { icon: PenLine, label: 'Add manually', short: 'Add', hint: 'Ten seconds, tops' },
  snap: { icon: Camera, label: 'Snap a receipt', short: 'Snap', hint: 'We read it, you check it', to: '/snap' },
  import: { icon: FileUp, label: 'Import a statement', short: 'Import', hint: 'A CSV from your bank app', to: '/import' },
};
