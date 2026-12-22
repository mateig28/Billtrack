/** Vireo is for adults. Same rule as server/src/lib/age.ts. */
export const MIN_AGE = 18;
export const ADULTS_ONLY = 'Vireo is for adults 18+.';

export const latestAdultBirthYear = () => new Date().getFullYear() - MIN_AGE;
