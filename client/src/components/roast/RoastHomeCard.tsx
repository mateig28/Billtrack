import { useState } from 'react';
import { Flame } from 'lucide-react';
import { HomeCard } from '@/components/home/HomeCard';
import { Button } from '@/components/ui/button';
import { lazySheet } from '@/lib/lazy-sheet';

const RoastSheet = lazySheet(() => import('./RoastSheet').then((m) => m.RoastSheet));

export function RoastHomeCard() {
  const [open, setOpen] = useState(false);
  return (
    <HomeCard title="Roast my month">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-caution/12 text-caution">
          <Flame className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <p className="text-sm text-text-2">An honest, slightly savage recap. With love.</p>
      </div>
      <Button variant="secondary" block onClick={() => setOpen(true)}>
        Roast me
      </Button>
      <RoastSheet open={open} onOpenChange={setOpen} />
    </HomeCard>
  );
}
