export type WishStatus = 'cooling' | 'ready' | 'bought' | 'skipped';
export type Verdict = 'comfortable' | 'tight' | 'not_yet';

/** A wishlist item as GET /api/wishlist returns it. */
export interface Wish {
  id: string;
  name: string;
  price: number;
  emoji: string | null;
  url: string | null;
  reason: string | null;
  status: WishStatus;
  createdAt: string;
  cooldownEndsAt: string;
  decidedAt: string | null;
  effort: string | null;
  goalImpact: { name: string; days: number } | null;
  verdict: { verdict: Verdict; title: string } | null;
}

export interface Saved {
  total: number;
  count: number;
}

export interface Wishlist {
  items: Wish[];
  saved: Saved;
  ready: number;
  cooldownHours: number;
}

export const WISHLIST_CHANGED_EVENT = 'vireo:wishlist-changed';

export function announceWishlistChange() {
  window.dispatchEvent(new Event(WISHLIST_CHANGED_EVENT));
}
