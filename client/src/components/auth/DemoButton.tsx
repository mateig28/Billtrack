import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';

/** Starts a fresh demo session as Alex. AuthContext navigates on success. */
export function useStartDemo() {
  const { startDemo } = useAuth();
  const { showToast } = useToast();
  const [starting, setStarting] = useState(false);

  const start = async () => {
    if (starting) return;
    setStarting(true);
    try {
      await startDemo();
    } catch (err) {
      showToast(apiErrorMessage(err, "Couldn't open the demo right now. Give it another go."), 'error');
      setStarting(false);
    }
  };

  return { start, starting };
}

type DemoButtonProps = Omit<ButtonProps, 'onClick' | 'loading' | 'children'> & { label?: string };

/** "Try the demo — no sign-up" with its own loading state. */
export function DemoButton({ label = 'Try the demo — no sign-up', className, variant = 'primary', size = 'lg', ...props }: DemoButtonProps) {
  const { start, starting } = useStartDemo();
  return (
    <Button type="button" variant={variant} size={size} onClick={start} aria-busy={starting || undefined} className={cn(starting && 'cursor-progress', className)} {...props}>
      {starting ? (
        <>
          <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
          Setting up Alex's money…
        </>
      ) : (
        <>
          <Sparkles aria-hidden="true" strokeWidth={1.75} />
          {label}
        </>
      )}
    </Button>
  );
}
