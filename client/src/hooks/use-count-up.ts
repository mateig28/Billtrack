import { useEffect, useRef, useState } from 'react';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Animates from the previous value to `target` (ease-out). Returns the current number. */
export function useCountUp(target: number, { duration = 700, enabled = true } = {}): number {
  const [value, setValue] = useState(enabled && !prefersReducedMotion() ? 0 : target);
  const fromRef = useRef(value);

  useEffect(() => {
    if (!enabled || prefersReducedMotion()) {
      setValue(target);
      fromRef.current = target;
      return;
    }
    const from = fromRef.current;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = from + (target - from) * eased;
      setValue(next);
      if (t < 1) frame = requestAnimationFrame(tick);
      else fromRef.current = target;
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [target, duration, enabled]);

  return value;
}
