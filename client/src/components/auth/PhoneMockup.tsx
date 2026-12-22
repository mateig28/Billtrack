import { useState } from 'react';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

/** Skeleton-style Home screen shown until the real screenshots exist. */
function HomePlaceholder() {
  const bars = ['h-6', 'h-10', 'h-8', 'h-14', 'h-9', 'h-12', 'h-7'];
  return (
    <div aria-hidden="true" className="flex h-full flex-col gap-4 bg-bg px-4 pb-4 pt-10">
      <div className="flex items-center justify-between">
        <div className="h-3 w-20 rounded-pill bg-surface-3" />
        <div className="size-7 rounded-full bg-surface-3" />
      </div>
      <div className="flex flex-col gap-2">
        <div className="h-2.5 w-16 rounded-pill bg-surface-3" />
        <div className="h-8 w-36 rounded-md bg-brand/40" />
        <div className="h-5 w-28 rounded-pill bg-brand-tint" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {[0, 1].map((i) => (
          <div key={i} className="flex flex-col gap-2 rounded-md border border-border bg-surface p-2.5">
            <div className="h-2 w-10 rounded-pill bg-surface-3" />
            <div className="h-3.5 w-14 rounded-pill bg-surface-3" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-3">
        <div className="h-2.5 w-24 rounded-pill bg-surface-3" />
        <div className="flex h-14 items-end gap-1.5">
          {bars.map((h, i) => (
            <div key={i} className={cn('flex-1 rounded-t-sm', h, i === 3 ? 'bg-chart-1' : 'bg-chart-6/40')} />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2.5 rounded-md border border-border bg-surface p-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-2.5">
            <div className="size-6 rounded-full bg-brand-tint" />
            <div className="h-2.5 flex-1 rounded-pill bg-surface-3" />
            <div className="h-2.5 w-8 rounded-pill bg-surface-3" />
          </div>
        ))}
      </div>
    </div>
  );
}

function Screenshot({ src }: { src: string }) {
  const [state, setState] = useState<'loading' | 'ok' | 'failed'>('loading');
  return (
    <>
      {state !== 'ok' && <HomePlaceholder />}
      {state !== 'failed' && (
        <img
          src={src}
          fetchPriority="high"
          width={560}
          height={1212}
          alt="Vireo Home screen: balance, safe-to-spend and this month's spending"
          className={cn('absolute inset-0 size-full object-cover object-top', state === 'loading' && 'opacity-0')}
          onLoad={(e) => setState(e.currentTarget.naturalWidth > 0 ? 'ok' : 'failed')}
          onError={() => setState('failed')}
        />
      )}
    </>
  );
}

/** CSS phone frame with the Home screenshot for the current theme. */
export function PhoneMockup({ className }: { className?: string }) {
  const { theme } = useTheme();
  const src = theme === 'light' ? '/landing/home-light.webp' : '/landing/home-dark.webp';
  return (
    <div className={cn('relative w-64 sm:w-72', className)}>
      <div className="relative aspect-9/19 overflow-hidden rounded-4xl border-8 border-surface-3 bg-bg shadow-float ring-1 ring-border-strong">
        <div aria-hidden="true" className="absolute left-1/2 top-2 z-10 h-5 w-20 -translate-x-1/2 rounded-pill bg-surface-3" />
        <Screenshot key={src} src={src} />
      </div>
    </div>
  );
}
