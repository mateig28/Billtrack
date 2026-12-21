import { useId, useMemo } from 'react';
import { cn } from '@/lib/utils';
import markSvg from '@/assets/brand/mark.svg?raw';
import lockupSvg from '@/assets/brand/lockup.svg?raw';
import stackedSvg from '@/assets/brand/stacked.svg?raw';

const SOURCES = { mark: markSvg, lockup: lockupSvg, stacked: stackedSvg } as const;

interface LogoProps {
  /** mark = bird only · lockup = horizontal mark + wordmark · stacked = mark above wordmark */
  variant?: keyof typeof SOURCES;
  className?: string;
  /** Accessible name; omit when the logo sits next to visible "Vireo" text. */
  title?: string;
}

/**
 * Inline brand SVG. Gradient colors follow the theme via --logo-from/--logo-to,
 * the wordmark uses currentColor, and every instance gets a unique gradient id.
 */
export function Logo({ variant = 'lockup', className, title = 'Vireo' }: LogoProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const html = useMemo(() => SOURCES[variant].replace(/__ID__/g, `vireo-${variant}-${uid}`), [variant, uid]);
  return (
    <span
      role="img"
      aria-label={title}
      className={cn('inline-flex shrink-0 text-text [&>svg]:h-full [&>svg]:w-auto', variant === 'mark' ? 'h-7' : 'h-8', className)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
