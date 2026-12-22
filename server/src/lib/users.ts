import jwt from 'jsonwebtoken';
import type { User } from '@prisma/client';

/** The user shape the client sees. Never includes the password hash. */
export function toPublicUser(u: User) {
  return {
    id: u.id,
    username: u.username,
    role: u.role,
    displayName: u.displayName,
    currency: u.currency,
    birthYear: u.birthYear,
    ageConfirmedAt: u.ageConfirmedAt,
    monthlyIncome: u.monthlyIncome,
    payday: u.payday,
    hourlyRate: u.hourlyRate,
    cooldownHours: u.cooldownHours,
    onboardingCompleted: u.onboardingCompleted,
    isDemo: u.isDemo,
    demoExpiresAt: u.demoExpiresAt,
    createdAt: u.createdAt,
  };
}

export type PublicUser = ReturnType<typeof toPublicUser>;

export function signToken(u: Pick<User, 'id' | 'username' | 'role'>, expiresIn: '1d' | '7d' = '7d'): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set');
  return jwt.sign({ userId: u.id, username: u.username, role: u.role }, secret, { expiresIn });
}
