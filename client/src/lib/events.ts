import { useEffect, useRef } from 'react';

/** Money was added or moved: anything on screen should refetch, quietly. */
const DATA_CHANGED_EVENT = 'vireo:data-changed';

/** Opens the "Speak it" sheet from anywhere. */
export const SPEAK_EVENT = 'vireo:speak';

/** Tells every open screen and card that the numbers moved. */
export const dataChanged = () => window.dispatchEvent(new Event(DATA_CHANGED_EVENT));

/** Runs `refresh` whenever data changes anywhere. Keep what is on screen while it loads: no skeletons. */
export function useDataChanged(refresh: () => unknown) {
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  });
  useEffect(() => {
    const run = () => void latest.current();
    window.addEventListener(DATA_CHANGED_EVENT, run);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, run);
  }, []);
}

/** For code outside React. Returns the unsubscribe function. */
export function onDataChanged(run: () => void) {
  window.addEventListener(DATA_CHANGED_EVENT, run);
  return () => window.removeEventListener(DATA_CHANGED_EVENT, run);
}
