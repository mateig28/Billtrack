import { Moon, Sun } from 'lucide-react';
import { useTheme, type Theme } from '@/lib/theme';
import { cn } from '@/lib/utils';

const OPTIONS: { value: Theme; label: string; blurb: string; Icon: typeof Moon }[] = [
  { value: 'dark', label: 'Dark', blurb: 'Easy on the eyes at 2 am', Icon: Moon },
  { value: 'light', label: 'Light', blurb: 'Crisp, like fresh paper', Icon: Sun },
];

/** Two tappable cards that switch the theme live — the whole page is the preview. */
export function ThemeChoice() {
  const { theme, setTheme } = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-2 gap-3">
      {OPTIONS.map(({ value, label, blurb, Icon }) => {
        const active = theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(value)}
            className={cn(
              'flex flex-col items-start gap-3 rounded-lg border p-4 text-left outline-none transition-colors duration-(--dur-fast) ease-vireo focus-visible:ring-2 focus-visible:ring-ring',
              active ? 'border-brand-soft/60 bg-brand-tint' : 'border-border bg-surface hover:border-border-strong',
            )}
          >
            <span
              className={cn(
                'flex size-9 items-center justify-center rounded-full',
                active ? 'bg-brand text-on-brand' : 'bg-surface-2 text-text-2',
              )}
            >
              <Icon className="size-4.5" aria-hidden="true" />
            </span>
            <span className="flex flex-col gap-0.5">
              <span className={cn('text-sm font-semibold', active ? 'text-brand-soft' : 'text-text')}>{label}</span>
              <span className="text-caption text-text-3">{blurb}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
