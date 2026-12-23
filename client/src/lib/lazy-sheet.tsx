import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';

/** Long enough after the page opens that it never competes with it. */
const PRELOAD_AFTER_MS = 4000;

/**
 * A sheet whose code loads the first time it opens, or quietly a few seconds after the page does.
 * Pages show up sooner, and by the time someone taps, the sheet is usually already here.
 */
export function lazySheet<P extends { open: boolean }>(load: () => Promise<ComponentType<P>>) {
  const Loaded = lazy(() => load().then((component) => ({ default: component }))) as unknown as ComponentType<P>;
  return function LazySheet(props: P) {
    const [opened, setOpened] = useState(props.open);
    // Stays mounted after the first time, so closing animates.
    if (props.open && !opened) setOpened(true);
    useEffect(() => {
      const timer = window.setTimeout(() => void load().catch(() => undefined), PRELOAD_AFTER_MS);
      return () => window.clearTimeout(timer);
    }, []);
    return opened ? (
      <Suspense fallback={null}>
        <Loaded {...props} />
      </Suspense>
    ) : null;
  };
}
