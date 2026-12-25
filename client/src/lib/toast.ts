import { toast } from 'sonner';

/** A short message at the bottom of the screen, read out by screen readers. */
export function showToast(message: string, type: 'success' | 'error' = 'success'): void {
  if (type === 'error') toast.error(message);
  else toast.success(message);
}
