import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

/** Icon button (compact) or labelled row (withLabel) that flips dark/light. */
export function ThemeToggle({ withLabel = false, className }: { withLabel?: boolean; className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  const Icon = theme === 'dark' ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${next} theme`}
      className={cn(
        'inline-flex items-center gap-2.5 rounded-md text-text-2 outline-none transition-colors duration-(--dur-fast) ease-vireo hover:bg-surface-3 hover:text-text focus-visible:ring-2 focus-visible:ring-ring',
        withLabel ? 'h-11 w-full px-3 text-sm font-medium' : 'size-11 justify-center',
        className,
      )}
    >
      <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
      {withLabel && <span>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>}
    </button>
  );
}
