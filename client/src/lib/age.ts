import type { User } from '@/types';

/** Vireo is for adults. Same rule as server/src/lib/age.ts. */
const MIN_AGE = 18;
export const ADULTS_ONLY = 'Vireo is for adults 18+.';

export const latestAdultBirthYear = () => new Date().getFullYear() - MIN_AGE;

/** A full, plausible year that makes someone too young. */
export const isUnderageYear = (value: string) => /^\d{4}$/.test(value.trim()) && Number(value) > latestAdultBirthYear();

export const isAdultYear = (value: string) => /^\d{4}$/.test(value.trim()) && Number(value) >= 1900 && Number(value) <= latestAdultBirthYear();

/**
 * Accounts that never confirmed their age, or finished setup without a birth year, are asked once.
 * (New accounts without a birth year give it during onboarding.)
 */
export const needsAgeCheck = (u: User) => !u.isDemo && (!u.ageConfirmedAt || (u.onboardingCompleted && !u.birthYear));

/** The age Future You speaks from: the one picked in the setup, else 30, or a few years ahead for anyone past that. */
export function futureAge(user: Pick<User, 'birthYear' | 'preferences'> | null): number {
  const today = user?.birthYear ? new Date().getFullYear() - user.birthYear : 20;
  const picked = user?.preferences?.futureAge;
  if (picked && picked > today) return picked;
  return today < 30 ? 30 : today + 5;
}
