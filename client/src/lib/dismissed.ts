import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';

const read = (key: string) => {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
};

/** Something a person can close once and never see again on this device. */
export function useDismissed(id: string) {
  const { user } = useAuth();
  const key = `vireo_seen_${id}_${user?.id ?? ''}`;
  const [dismissed, setDismissed] = useState(() => read(key));
  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(key, '1');
    } catch {
      // Private mode: it stays away until the next visit.
    }
  };
  return { dismissed, dismiss };
}
