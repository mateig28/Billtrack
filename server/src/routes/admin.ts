import { Router } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../db';
import { authenticate, requireAdmin, AuthRequest } from '../middleware/auth';
import { handle, parseOr400, z } from '../lib/http';
import { isUniqueViolation, passwordField, usernameField } from '../lib/users';
import { purgeSocial } from '../social/service';

const router = Router();

// Every admin route requires authentication + the admin role
router.use(authenticate, requireAdmin);

const select = { id: true, username: true, role: true, createdAt: true } as const;
const role = z.enum(['admin', 'user'], { error: 'Role must be "admin" or "user"' });

const isLastAdmin = async (id: string) =>
  (await prisma.user.count({ where: { role: 'admin', id: { not: id } } })) === 0 && (await prisma.user.count({ where: { role: 'admin', id } })) === 1;

// GET /api/admin/users
router.get(
  '/users',
  handle<AuthRequest>(async (_req, res) => {
    res.json(await prisma.user.findMany({ where: { isBot: false }, select, orderBy: { createdAt: 'asc' } }));
  }),
);

// POST /api/admin/users
router.post(
  '/users',
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(z.object({ username: usernameField, password: passwordField, role: role.default('user') }), req.body, res);
    if (!body) return;
    try {
      const user = await prisma.user.create({ data: { username: body.username, passwordHash: await bcrypt.hash(body.password, 10), role: body.role }, select });
      res.status(201).json(user);
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      res.status(400).json({ error: 'That username is already taken' });
    }
  }),
);

// PUT /api/admin/users/:id — change role or password
router.put(
  '/users/:id',
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(z.object({ role: role.optional(), password: passwordField.optional() }), req.body, res);
    if (!body) return;
    const { id } = req.params;
    if (!(await prisma.user.count({ where: { id } }))) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    if (body.role === 'user' && (await isLastAdmin(id))) {
      res.status(400).json({ error: 'That’s the only admin. Make someone else admin first.' });
      return;
    }
    const updated = await prisma.user.update({
      where: { id },
      data: { role: body.role, ...(body.password && { passwordHash: await bcrypt.hash(body.password, 10) }) },
      select,
    });
    res.json(updated);
  }),
);

// DELETE /api/admin/users/:id — everything the user owns goes with them (database cascades)
router.delete(
  '/users/:id',
  handle<AuthRequest>(async (req, res) => {
    const { id } = req.params;
    if (id === req.user!.userId) {
      res.status(400).json({ error: "You can't delete your own account" });
      return;
    }
    await purgeSocial([id]);
    const { count } = await prisma.user.deleteMany({ where: { id } });
    if (!count) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ message: 'User deleted' });
  }),
);

export default router;
