import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Tone = 'brand' | 'positive' | 'caution' | 'negative';
const STROKE: Record<Tone, string> = {
  brand: 'var(--brand-soft)',
  positive: 'var(--positive)',
  caution: 'var(--caution)',
  negative: 'var(--negative)',
};

interface ProgressRingProps {
  /** 0–100 */
  value: number;
  size?: number;
  thickness?: number;
  tone?: Tone;
  children?: ReactNode;
  className?: string;
  label?: string;
}

/** Circular progress that animates from 0 on mount. */
export function ProgressRing({ value, size = 64, thickness = 6, tone = 'brand', children, className, label }: ProgressRingProps) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const f = requestAnimationFrame(() => setShown(Math.max(0, Math.min(100, value))));
    return () => cancelAnimationFrame(f);
  }, [value]);

  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;

  return (
    <div
      className={cn('relative inline-grid shrink-0 place-items-center', className)}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      aria-label={label}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={thickness} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={STROKE[tone]}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - shown / 100)}
          style={{ transition: 'stroke-dashoffset 900ms var(--ease)' }}
        />
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center text-center">{children}</div>}
    </div>
  );
}
