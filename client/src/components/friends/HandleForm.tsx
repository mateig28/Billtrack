import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { Field, Input } from '@/components/ui/input';
import api from '@/lib/api';

export const cleanHandle = (raw: string) => raw.replace(/^@/, '').toLowerCase().replace(/\s/g, '');

/** A handle box that says whether it is free while you type. */
export function HandleInput({ value, onChange, current, error, id = 'handle' }: { value: string; onChange: (v: string) => void; current?: string | null; error?: string; id?: string }) {
  const [check, setCheck] = useState<{ handle: string; available: boolean; reason: string | null } | null>(null);

  useEffect(() => {
    if (value.length < 3 || value === current) return;
    const timer = window.setTimeout(() => {
      api
        .get('/social/handle-check', { params: { handle: value } })
        .then(({ data }) => setCheck(data))
        .catch(() => undefined); // Saving checks again anyway.
    }, 400);
    return () => window.clearTimeout(timer);
  }, [value, current]);

  const known = check?.handle === value && value !== current ? check : null;
  return (
    <Field label="Handle" htmlFor={id} error={error ?? (known && !known.available ? (known.reason ?? undefined) : undefined)} hint="How friends find you. Your login username stays private.">
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-text-3" aria-hidden="true">
          @
        </span>
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(cleanHandle(e.target.value))}
          placeholder="e.g. sam.saves"
          maxLength={24}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          className="pr-10 pl-8"
        />
        {known?.available && <Check className="absolute top-1/2 right-3.5 size-4.5 -translate-y-1/2 text-positive" aria-label="Available" />}
      </div>
    </Field>
  );
}
