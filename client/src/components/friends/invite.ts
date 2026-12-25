// An invite link opened before signing in is remembered until the account is ready, then turned into a request.
import api, { apiErrorMessage } from '@/lib/api';

const KEY = 'vireo_invite';
/** Forgotten after a week, so an old link on a shared phone doesn't surprise the next person. */
const TTL_MS = 7 * 86_400_000;

export function rememberInvite(code: string, name: string): void {
  localStorage.setItem(KEY, JSON.stringify({ code, name, at: Date.now() }));
}

export function pendingInvite(): { code: string; name: string } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { code?: string; name?: string; at?: number } | null;
    if (saved?.code && saved.name && Date.now() - (saved.at ?? 0) < TTL_MS) return { code: saved.code, name: saved.name };
  } catch {
    /* unreadable: forget it */
  }
  localStorage.removeItem(KEY);
  return null;
}

/** Sends the waiting request, once. Returns a line to show, or null when there was nothing to send. */
export async function sendPendingInvite(): Promise<{ ok: boolean; message: string } | null> {
  const invite = pendingInvite();
  if (!invite) return null;
  localStorage.removeItem(KEY);
  try {
    const { data } = await api.post<{ status: string; name: string }>('/social/requests', { code: invite.code });
    return { ok: true, message: data.status === 'accepted' ? `You and ${data.name} are now friends.` : `Friend request sent to ${data.name}.` };
  } catch (err) {
    return { ok: false, message: apiErrorMessage(err) };
  }
}
