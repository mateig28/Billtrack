import { useEffect, useRef } from 'react';
import { PartyPopper, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const COLORS = ['bg-brand', 'bg-brand-soft', 'bg-positive', 'bg-caution'];
const PIECES = 28;

/** A small burst and the server's words when something is let go. Calm version with reduced motion. */
export function Celebration({ message, onClose }: { message: string; onClose: () => void }) {
  const burst = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(onClose, 5000);
    return () => window.clearTimeout(timer);
  }, [onClose]);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const animations = [...(burst.current?.children ?? [])].map((piece, i) => {
      const angle = (i / PIECES) * Math.PI * 2;
      const distance = 90 + (i % 5) * 22;
      const x = Math.cos(angle) * distance;
      const y = Math.sin(angle) * distance;
      return piece.animate(
        [
          { transform: 'translate(0, 0) rotate(0deg)', opacity: 1 },
          { transform: `translate(${x}px, ${y}px) rotate(${180 + i * 20}deg)`, opacity: 1, offset: 0.6 },
          { transform: `translate(${x * 1.1}px, ${y + 70}px) rotate(${360 + i * 20}deg)`, opacity: 0 },
        ],
        { duration: 1100 + (i % 4) * 120, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'forwards' },
      );
    });
    return () => animations.forEach((a) => a.cancel());
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-40 grid place-items-center overflow-hidden px-6">
      <div ref={burst} aria-hidden="true" className="absolute top-1/2 left-1/2 motion-reduce:hidden">
        {Array.from({ length: PIECES }, (_, i) => (
          <span key={i} className={cn('absolute size-2 rounded-xs opacity-0', i % 3 === 0 && 'rounded-full', COLORS[i % COLORS.length])} />
        ))}
      </div>
      <div
        role="status"
        className="pointer-events-auto relative flex w-full max-w-sm flex-col items-center gap-3 rounded-xl border border-brand-soft/40 bg-surface p-6 text-center shadow-float animate-in fade-in-0 zoom-in-90"
      >
        <span className="grid size-14 place-items-center rounded-full bg-brand-tint text-brand-soft">
          <PartyPopper className="size-7" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <p className="font-display-tight text-xl leading-snug text-text">{message}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-2 right-2 grid size-9 place-items-center rounded-sm text-text-3 outline-none hover:bg-surface-3 hover:text-text focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4.5" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}
