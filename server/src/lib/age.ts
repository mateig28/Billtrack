/** Vireo is for adults. */
export const MIN_AGE = 18;

/** Only the year is stored, so this is "turns 18 or more this year"; sign-up also asks people to confirm. */
export const isAdultBirthYear = (year: number, now = new Date()) => now.getUTCFullYear() - year >= MIN_AGE;
