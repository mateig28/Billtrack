import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/progress';

interface WorkingCardProps {
  title: string;
  lines: string[];
  /** Roughly how long this usually takes, in seconds (drives the progress curve). */
  expectedSeconds: number;
  /** Offer a way out after this many seconds. */
  skipAfter?: number;
  skipLabel?: string;
  onSkip?: () => void;
}

/** Calm progress state for slow (AI) steps: an easing progress bar and rotating, friendly copy. */
export function WorkingCard({ title, lines, expectedSeconds, skipAfter, skipLabel, onSkip }: WorkingCardProps) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const id = window.setInterval(() => setElapsed((Date.now() - started) / 1000), 250);
    return () => window.clearInterval(id);
  }, []);

  // Fast at first, then creeps toward 95% — honest enough, never "stuck at 100".
  const value = 95 * (1 - Math.exp(-elapsed / (expectedSeconds * 0.6)));
  const line = elapsed > expectedSeconds * 1.2 ? 'Taking a little longer than usual. Hang tight — it’s worth it.' : lines[Math.floor(elapsed / 3.5) % lines.length];

  return (
    <div className="flex flex-col items-center gap-5 rounded-xl border border-border bg-surface px-6 py-12 text-center" role="status" aria-live="polite">
      <span className="relative grid size-14 place-items-center rounded-full bg-brand-tint text-brand-soft">
        <span className="absolute inset-0 animate-ping rounded-full bg-brand-tint motion-reduce:hidden" aria-hidden="true" />
        <Sparkles className="relative size-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <div className="flex flex-col gap-1.5">
        <p className="font-display-tight text-xl text-text">{title}</p>
        <p className="min-h-5 text-sm text-text-2">{line}</p>
      </div>
      <ProgressBar value={value} className="max-w-xs" aria-label={title} />
      {onSkip && skipAfter !== undefined && elapsed > skipAfter && (
        <Button variant="ghost" size="sm" onClick={onSkip}>
          {skipLabel ?? 'Skip'}
        </Button>
      )}
    </div>
  );
}
