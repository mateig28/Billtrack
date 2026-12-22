import { useEffect, useRef, useState } from 'react';
import { Hourglass } from 'lucide-react';
import { Button } from '@/components/ui/button';

const CAPTIONS = [
  'Reading the total…',
  'Finding the date…',
  'Spotting the merchant…',
  'Checking every line…',
  'Picking a category…',
  'Almost there…',
];

interface Props {
  image: string;
  onCancel: () => void;
}

/** Step 2: the photo with a soft green line sweeping down while the AI reads it. */
export function ScanningView({ image, onCancel }: Props) {
  const lineRef = useRef<HTMLDivElement>(null);
  const [seconds, setSeconds] = useState(0);
  const [reduced] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const el = lineRef.current;
    if (!el || reduced || typeof el.animate !== 'function') return;
    const anim = el.animate(
      [
        { top: '-4rem', opacity: 0 },
        { opacity: 1, offset: 0.12 },
        { opacity: 1, offset: 0.88 },
        { top: '100%', opacity: 0 },
      ],
      { duration: 2200, iterations: Infinity, easing: 'cubic-bezier(0.45, 0, 0.55, 1)', direction: 'alternate' },
    );
    return () => anim.cancel();
  }, [reduced]);

  const caption = CAPTIONS[Math.min(Math.floor(seconds / 3), CAPTIONS.length - 1)];

  return (
    <div className="flex flex-col items-center gap-5" data-testid="snap-scanning">
      <div className="relative w-fit max-w-full overflow-hidden sm:max-w-xs rounded-xl border border-border bg-surface-2 shadow-float">
        <img src={image} alt="Your photo, being read" className="block max-h-[38dvh] w-auto max-w-full object-contain sm:max-h-[52dvh]" />
        <div className="pointer-events-none absolute inset-0 bg-brand/10" aria-hidden="true" />
        {reduced ? (
          <div
            className="pointer-events-none absolute inset-0 bg-linear-to-b from-transparent via-brand-soft/25 to-transparent"
            aria-hidden="true"
          />
        ) : (
          <div ref={lineRef} className="pointer-events-none absolute inset-x-0 h-16" style={{ top: '-4rem' }} aria-hidden="true">
            <div className="h-full w-full bg-linear-to-b from-transparent to-brand-soft/35" />
            <div className="h-0.5 w-full bg-brand-soft shadow-float" />
          </div>
        )}
      </div>

      <div className="flex min-h-16 flex-col items-center gap-1.5 text-center" aria-live="polite">
        <p className="font-display-tight text-lg text-text">{caption}</p>
        {seconds >= 15 ? (
          <p className="flex max-w-xs items-center gap-1.5 text-caption text-text-2">
            <Hourglass className="size-3.5 shrink-0 text-caution" aria-hidden="true" />
            The AI is busy today, hang tight. This can take up to a minute.
          </p>
        ) : (
          <p className="text-caption text-text-3">Usually a few seconds.</p>
        )}
      </div>

      <Button variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  );
}
