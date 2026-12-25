// The browser side of Web Push: what this device can do, and switching it on and off.
import api from '@/lib/api';

export type PushState = 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on';

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!supported()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function pushState(): Promise<PushState> {
  // On iPhone and iPad, push exists only for apps added to the Home Screen.
  if (isIos() && !isInstalled()) return 'ios-install';
  if (!supported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' && (await currentSubscription()) ? 'on' : 'off';
}

function keyBytes(base64: string) {
  const padded = base64.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

/** Must be called from a tap: the browser only asks permission then. Throws with a message worth showing. */
export async function enablePush(publicKey: string): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  if (!(await navigator.serviceWorker.getRegistration())) throw new Error('This page isn’t ready for push yet. Reload and try again.');
  const registration = await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) };
  let subscription: PushSubscription;
  try {
    subscription = await registration.pushManager.subscribe(options);
  } catch {
    // An old subscription made with another key gets in the way: clear it and try once more.
    await (await registration.pushManager.getSubscription())?.unsubscribe();
    try {
      subscription = await registration.pushManager.subscribe(options);
    } catch {
      throw new Error('Your browser couldn’t set up push. Private windows and some browsers block it.');
    }
  }
  await api.post('/notifications/subscribe', subscription.toJSON());
  return 'on';
}

export async function disablePush(): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await api.post('/notifications/unsubscribe', { endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}

/** Keeps this device's subscription attached to whoever is signed in. Never asks for permission. */
export async function syncPush(): Promise<void> {
  try {
    if (!supported() || Notification.permission !== 'granted') return;
    const subscription = await currentSubscription();
    if (subscription) await api.post('/notifications/subscribe', subscription.toJSON());
  } catch {
    // Settings shows the real state and lets them try again.
  }
}

/** After signing out, the next person on this device mustn't get the last one's pushes. */
export async function dropPushAfterSignOut(): Promise<void> {
  try {
    await (await currentSubscription())?.unsubscribe();
  } catch {
    // Nothing to clean up.
  }
}
