import { useRef, useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { formatDate } from '@/lib/format';
import { endedOn, Icon, measureText } from './shared';
import type { ChallengeView } from './types';

/** The end screen: a card worth sharing. Amounts stay off unless switched on. */
export function ResultCard({ challenge }: { challenge: ChallengeView }) {
  const [amounts, setAmounts] = useState(false);
  const [busy, setBusy] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const won = challenge.status === 'won';
  const day = (d: string) => formatDate(d, { day: 'numeric', month: 'short' });
  const canShare = typeof navigator !== 'undefined' && !!navigator.canShare;

  const save = async (share: boolean) => {
    if (!card.current) return;
    setBusy(true);
    try {
      const { toPng } = await import('html-to-image');
      const url = await toPng(card.current, { pixelRatio: 3 });
      const name = `vireo-challenge-${challenge.startDate}.png`;
      if (share) {
        const file = new File([await (await fetch(url)).blob()], name, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file] }).catch(() => {});
          return;
        }
      }
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      toast.success('Image saved. Brag responsibly.');
    } catch {
      toast.error('Couldn’t make the image. A screenshot works too.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div ref={card} className="rounded-xl bg-bg p-3">
        <article className="flex flex-col items-center gap-3 rounded-lg border border-border bg-surface p-6 text-center">
          <Logo className="h-7" />
          <span className={`grid size-20 place-items-center rounded-full ${won ? 'bg-brand-tint text-brand-soft' : 'bg-surface-3 text-text-3'}`}>
            <Icon name={won ? 'Trophy' : challenge.icon} className="size-9" />
          </span>
          <h3 className="font-display-tight text-2xl break-words text-text">{won ? 'Challenge complete' : 'So close. Next time.'}</h3>
          <p className="text-base font-semibold break-words text-text">{challenge.title}</p>
          <p className="text-caption text-text-3">
            {day(challenge.startDate)} – {day(endedOn(challenge))} · {won ? 100 : challenge.progress}%
          </p>
          {amounts && <p className="tabular text-sm font-medium text-brand-soft">{measureText(challenge)}</p>}
          <p className="w-full border-t border-border pt-3 text-xs text-text-3">Vireo · Money that grows with you.</p>
        </article>
      </div>
      {challenge.measure?.unit === 'money' && (
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm text-text-2">
          Show amounts on the card
          <input type="checkbox" className="size-5 accent-brand" checked={amounts} onChange={(e) => setAmounts(e.target.checked)} />
        </label>
      )}
      <div className="flex gap-2">
        {canShare && (
          <Button className="flex-1" loading={busy} onClick={() => void save(true)}>
            <Share2 /> Share
          </Button>
        )}
        <Button className="flex-1" variant="secondary" disabled={busy} onClick={() => void save(false)}>
          <Download /> Save image
        </Button>
      </div>
    </div>
  );
}
