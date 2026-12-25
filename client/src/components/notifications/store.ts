// One poll for the whole app, however many bells are on screen. Only runs while the page is visible.
import { useSyncExternalStore } from 'react';
import api, { TOKEN_KEY } from '@/lib/api';
import { DATA_CHANGED_EVENT } from '@/lib/events';
import { dropPushAfterSignOut, syncPush } from './push-client';

const EVERY = 10_000;
const listeners = new Set<() => void>();
let unread = 0;
let timer: number | undefined;
let busy = false;
let zoneSent = false;
let session = 0;

export function setUnread(next: number) {
  if (next === unread) return;
  unread = next;
  listeners.forEach((l) => l());
}

async function poll() {
  window.clearTimeout(timer);
  timer = undefined;
  if (!listeners.size || document.visibilityState !== 'visible') return;
  if (!busy) {
    busy = true;
    const mine = session;
    try {
      const tz = zoneSent ? undefined : Intl.DateTimeFormat().resolvedOptions().timeZone;
      const { data } = await api.get<{ unread: number }>('/notifications/poll', { params: { tz } });
      // An answer for an account that has since signed out is nobody's business.
      if (mine === session) {
        zoneSent = true;
        setUnread(data.unread);
      }
    } catch {
      // Offline or a hiccup: the next round will do.
    } finally {
      busy = false;
    }
  }
  window.clearTimeout(timer);
  if (listeners.size && document.visibilityState === 'visible') timer = window.setTimeout(poll, EVERY);
}

const pollNow = () => void poll();

function subscribe(listener: () => void) {
  if (!listeners.size) {
    document.addEventListener('visibilitychange', pollNow);
    window.addEventListener(DATA_CHANGED_EVENT, pollNow);
    void syncPush();
    // After the current tick, so both bells are registered before the first request.
    timer = window.setTimeout(poll, 0);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', pollNow);
    window.removeEventListener(DATA_CHANGED_EVENT, pollNow);
    // The bells only disappear for good on sign-out.
    if (!localStorage.getItem(TOKEN_KEY)) {
      session += 1;
      unread = 0;
      zoneSent = false;
      void dropPushAfterSignOut();
    }
  };
}

export const useUnread = () => useSyncExternalStore(subscribe, () => unread);
