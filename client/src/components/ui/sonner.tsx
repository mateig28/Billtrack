import { CircleCheck, Info, Loader2, CircleAlert, TriangleAlert } from 'lucide-react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';
import { useTheme } from '@/lib/theme';
import { useIsDesktop } from '@/hooks/use-media-query';

/** App-wide toaster. Use `showToast()` from lib/toast, or `toastWithUndo()` from lib/undo. */
const Toaster = (props: ToasterProps) => {
  const { theme } = useTheme();
  const isDesktop = useIsDesktop();

  return (
    <Sonner
      theme={theme}
      position={isDesktop ? 'bottom-right' : 'top-center'}
      offset={isDesktop ? 24 : 16}
      icons={{
        success: <CircleCheck className="size-4 text-positive" strokeWidth={1.75} />,
        info: <Info className="size-4 text-brand-soft" strokeWidth={1.75} />,
        warning: <TriangleAlert className="size-4 text-caution" strokeWidth={1.75} />,
        error: <CircleAlert className="size-4 text-negative" strokeWidth={1.75} />,
        loading: <Loader2 className="size-4 animate-spin text-text-3" />,
      }}
      toastOptions={{
        classNames: {
          toast: '!rounded-md !border-border-strong !bg-surface !text-text !shadow-float !font-sans',
          description: '!text-text-2',
        },
      }}
      style={
        {
          '--normal-bg': 'var(--surface)',
          '--normal-text': 'var(--text)',
          '--normal-border': 'var(--border-strong)',
          '--border-radius': 'var(--r-md)',
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
