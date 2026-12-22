import type { Ref } from 'react';
import { Lightbulb } from 'lucide-react';
import { Logo } from '@/components/ui/logo';
import { MODE_LABELS, type Roast, type RoastMode } from './types';

/** The shareable card. Everything inside the ref ends up in the saved image. */
export function RoastCard({ roast, mode, monthLabel, ref }: { roast: Roast; mode: RoastMode; monthLabel: string; ref: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className="rounded-xl bg-bg p-3">
      <article className="relative flex flex-col gap-4 overflow-hidden rounded-lg border border-border bg-surface p-5">
        <div aria-hidden="true" className="pointer-events-none absolute -top-20 -right-16 size-52 rounded-full bg-brand-tint blur-3xl" />
        <header className="relative flex items-center justify-between gap-3">
          <Logo className="h-7" />
          <span className="flex flex-col items-end">
            <span className="text-caption font-semibold text-text">{monthLabel}</span>
            <span className="text-xs text-text-3">{MODE_LABELS[mode]}</span>
          </span>
        </header>
        <h3 className="font-display-tight relative text-2xl leading-tight break-words text-text">{roast.title}</h3>
        <ol className="relative flex flex-col gap-3">
          {roast.lines.map((line, i) => (
            <li key={i} className="flex gap-3">
              <span className="tabular mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-surface-3 text-xs font-semibold text-text-2">{i + 1}</span>
              <span className="min-w-0 text-sm break-words text-text">{line}</span>
            </li>
          ))}
        </ol>
        <p className="relative rounded-md bg-brand-tint p-3 text-sm font-medium break-words text-brand-soft">{roast.verdict}</p>
        <p className="relative flex gap-2 text-sm text-text-2">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-caution" strokeWidth={1.75} aria-hidden="true" />
          <span className="min-w-0 break-words">
            <span className="font-semibold text-text">One tip: </span>
            {roast.oneTip}
          </span>
        </p>
        <footer className="relative border-t border-border pt-3 text-center text-xs text-text-3">Vireo · Money that grows with you.</footer>
      </article>
    </div>
  );
}
