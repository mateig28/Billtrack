/** Hidden category (one for money in, one for money out) used by rows that only move cash between people. */
export const FRIENDS_CATEGORY = 'Friends';
export const SHARED_ROW_MESSAGE = 'This one belongs to a split or a debt. Change it from Friends.';
export const guestParty = (id: string) => `g:${id}`;
export const isGuest = (party: string) => party.startsWith('g:');
export const guestIdOf = (party: string) => party.slice(2);
