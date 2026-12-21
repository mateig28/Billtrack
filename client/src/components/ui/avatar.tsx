import { cn } from '@/lib/utils';

interface AvatarProps {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZES = { sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-14 text-lg' } as const;

/** Initials on a brand tint. No photos (we don't collect them). */
export function Avatar({ name, size = 'md', className }: AvatarProps) {
  const initials =
    name
      .replace(/[_\-.]+/g, ' ')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || '?';
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-grid shrink-0 select-none place-items-center rounded-full border border-brand-soft/30 bg-brand-tint font-semibold text-brand-soft',
        SIZES[size],
        className,
      )}
    >
      {initials}
    </span>
  );
}
