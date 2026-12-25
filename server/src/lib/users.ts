import jwt from 'jsonwebtoken';
import { Prisma, type User } from '@prisma/client';
import { z } from './http';
import { readPreferences } from './preferences';

export const usernameField = z
  .string({ error: 'Pick a username' })
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,20}$/, 'Usernames are 3–20 characters: lowercase letters, numbers and _');

export const passwordField = z.string({ error: 'Pick a password' }).min(8, 'Passwords need at least 8 characters').max(200, 'That password is a bit too long');

/** Did a write fail because the value is already taken? */
export const isUniqueViolation = (err: unknown): boolean => err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

/** The user shape the client sees. Never includes the password hash. */
export function toPublicUser(u: User) {
  return {
    id: u.id,
    username: u.username,
    role: u.role,
    displayName: u.displayName,
    handle: u.handle?.split('~')[0] ?? null,
    currency: u.currency,
    birthYear: u.birthYear,
    ageConfirmedAt: u.ageConfirmedAt,
    monthlyIncome: u.monthlyIncome,
    payday: u.payday,
    hourlyRate: u.hourlyRate,
    cooldownHours: u.cooldownHours,
    onboardingCompleted: u.onboardingCompleted,
    preferences: readPreferences(u.preferences),
    isDemo: u.isDemo,
    demoExpiresAt: u.demoExpiresAt,
    createdAt: u.createdAt,
  };
}

export function signToken(u: Pick<User, 'id' | 'username' | 'role'>, expiresIn: '1d' | '7d' = '7d'): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set');
  return jwt.sign({ userId: u.id, username: u.username, role: u.role }, secret, { expiresIn });
}
