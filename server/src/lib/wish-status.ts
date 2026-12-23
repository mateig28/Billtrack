import type { WishlistItem } from '@prisma/client';

/** Status is computed on read: a cooling item whose time is up is "ready". */
export function liveStatus(item: Pick<WishlistItem, 'status' | 'cooldownEndsAt'>, now = new Date()) {
  return item.status === 'cooling' && item.cooldownEndsAt <= now ? 'ready' : item.status;
}
