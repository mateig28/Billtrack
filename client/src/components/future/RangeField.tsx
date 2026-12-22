import { useId, type ReactNode } from 'react';
import { Slider } from 'radix-ui';

interface RangeFieldProps {
  label: string;
  /** The current value, formatted for people. */
  display: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  hint?: ReactNode;
}

/** Labelled slider with a 40px touch area. */
export function RangeField({ label, display, value, min, max, step, onChange, hint }: RangeFieldProps) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col">
      <div className="flex items-baseline justify-between gap-3">
        <span id={id} className="text-sm font-medium text-text-2">
          {label}
        </span>
        <span className="tabular shrink-0 text-base font-semibold text-text">{display}</span>
      </div>
      <Slider.Root
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => onChange(v)}
        className="relative flex h-10 w-full touch-none select-none items-center"
      >
        <Slider.Track className="relative h-1.5 grow rounded-full bg-surface-3">
          <Slider.Range className="absolute h-full rounded-full bg-brand-soft" />
        </Slider.Track>
        <Slider.Thumb
          aria-labelledby={id}
          aria-valuetext={display}
          className="relative block size-6 cursor-grab rounded-full border-2 border-brand-soft bg-surface outline-none after:absolute after:-inset-2 focus-visible:ring-4 focus-visible:ring-brand-tint active:cursor-grabbing"
        />
      </Slider.Root>
      {hint && <p className="text-caption text-text-3">{hint}</p>}
    </div>
  );
}
