import { Router } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { handle, parseOr400, rateLimit, z } from '../lib/http';
import { isUniqueViolation, passwordField, signToken, toPublicUser, usernameField } from '../lib/users';
import { MAX_AMOUNT } from '../lib/fields';
import { isAdultBirthYear } from '../lib/age';
import { changeCurrency } from '../social/currency';
import { purgeSocial, SocialError } from '../social/service';

const router = Router();

const authLimiter = rateLimit({
  limit: 10,
  windowMs: 60_000,
  message: 'Too many attempts. Take a breath and try again in a minute.',
});

/** A real hash, so checking a password takes as long for a username that doesn't exist. */
const NO_USER_HASH = bcrypt.hashSync('no such user', 10);

const birthYearSchema = z
  .number({ error: 'Add your birth year' })
  .int()
  .min(1900, 'Check that birth year')
  .refine(isAdultBirthYear, 'Vireo is for adults 18+. Check that year.');

/** Setup can't finish without an adult birth year, sent now or saved earlier. */
export async function hasAdultBirthYear(userId: string, incoming?: number): Promise<boolean> {
  const year = incoming ?? (await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { birthYear: true } })).birthYear;
  return year !== null && isAdultBirthYear(year);
}

export const BIRTH_YEAR_NEEDED = { error: 'Add your birth year to finish. Vireo is for adults 18+.', field: 'birthYear' };

const loginSchema = z.object({
  username: z.string({ error: 'Username and password are required' }).trim().toLowerCase().min(1, 'Username and password are required'),
  password: z.string({ error: 'Username and password are required' }).min(1, 'Username and password are required'),
});

const signupSchema = z.object({
  username: usernameField,
  password: passwordField,
  adult: z.literal(true, { error: 'Vireo is for adults 18+. Tick the box to confirm your age.' }),
});

// POST /api/auth/login
router.post(
  '/login',
  authLimiter,
  handle(async (req, res) => {
    const body = parseOr400(loginSchema, req.body, res);
    if (!body) return;
    const user = await prisma.user.findUnique({ where: { username: body.username } });
    // Same message and timing for an unknown user and a wrong password. Demo accounts have no usable password.
    const ok = await bcrypt.compare(body.password, user?.passwordHash ?? NO_USER_HASH);
    if (!user || !ok || user.isDemo) {
      res.status(401).json({ error: 'Wrong username or password' });
      return;
    }
    res.json({ token: signToken(user), user: toPublicUser(user) });
  }),
);

// POST /api/auth/signup — anyone can create an account (role "user")
router.post(
  '/signup',
  authLimiter,
  handle(async (req, res) => {
    const body = parseOr400(signupSchema, req.body, res);
    if (!body) return;
    const taken = { error: 'That username is taken. Try another one.', field: 'username' };
    if (body.username.startsWith('demo_')) {
      res.status(400).json(taken);
      return;
    }
    try {
      const user = await prisma.user.create({
        data: { username: body.username, passwordHash: await bcrypt.hash(body.password, 10), role: 'user', ageConfirmedAt: new Date() },
      });
      res.status(201).json({ token: signToken(user), user: toPublicUser(user) });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      res.status(409).json(taken);
    }
  }),
);

// GET /api/auth/me
router.get(
  '/me',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!user) {
      res.status(401).json({ error: 'Your session has ended. Please log in again.' });
      return;
    }
    res.json(toPublicUser(user));
  }),
);

const currencies = new Set(Intl.supportedValuesOf('currency'));

export const profileSchema = z
  .object({
    displayName: z.string().trim().max(40, 'Keep your name under 40 characters').nullable(),
    currency: z.string().refine((c) => currencies.has(c), 'Pick a currency from the list'),
    birthYear: birthYearSchema,
    monthlyIncome: z.number().min(0, 'Money in can’t be negative').max(MAX_AMOUNT, 'That amount is too large').nullable(),
    payday: z.number().int().min(1, 'Payday is a day of the month (1–31)').max(31, 'Payday is a day of the month (1–31)').nullable(),
    hourlyRate: z.number().min(0).max(MAX_AMOUNT, 'That amount is too large').nullable(),
    cooldownHours: z.union([z.literal(24), z.literal(48), z.literal(72), z.literal(168)]),
    onboardingCompleted: z.boolean(),
  })
  .partial();

// PATCH /api/auth/me — update profile fields
router.patch(
  '/me',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(profileSchema, req.body, res);
    if (!body) return;
    if (body.onboardingCompleted && !(await hasAdultBirthYear(req.user!.userId, body.birthYear))) {
      res.status(400).json(BIRTH_YEAR_NEEDED);
      return;
    }
    if (body.currency) {
      try {
        await changeCurrency(req.user!.userId, body.currency);
      } catch (err) {
        if (!(err instanceof SocialError)) throw err;
        res.status(err.status).json({ error: err.message, field: 'currency' });
        return;
      }
    }
    const user = await prisma.user.update({
      where: { id: req.user!.userId },
      data: { ...body, displayName: body.displayName === '' ? null : body.displayName },
    });
    res.json(toPublicUser(user));
  }),
);

const confirmAgeSchema = z.object({
  adult: z.literal(true, { error: 'Tick the box to confirm you’re 18 or older.' }),
  birthYear: birthYearSchema,
});

// POST /api/auth/confirm-age — asked once of accounts that never confirmed (or have no birth year)
router.post(
  '/confirm-age',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(confirmAgeSchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    // Keep the first time they confirmed
    await prisma.user.updateMany({ where: { id: userId, ageConfirmedAt: null }, data: { ageConfirmedAt: new Date() } });
    const user = await prisma.user.update({ where: { id: userId }, data: { birthYear: body.birthYear } });
    res.json(toPublicUser(user));
  }),
);

// DELETE /api/auth/me — delete the account and everything in it (cascades)
router.delete(
  '/me',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!user) {
      res.status(204).end();
      return;
    }
    if (user.role === 'admin' && (await prisma.user.count({ where: { role: 'admin' } })) <= 1) {
      res.status(400).json({ error: 'You’re the only admin. Make someone else admin before deleting this account.' });
      return;
    }
    await purgeSocial([userId]);
    await prisma.user.deleteMany({ where: { id: userId } });
    res.status(204).end();
  }),
);

export default router;
