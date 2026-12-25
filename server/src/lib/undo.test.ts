import type { MonthlyBudget } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { beforeAll, describe, expect, it } from 'vitest';
import { readUndoToken, undoToken } from './undo';

const row = { id: 'b1', amount: 120, month: 12, year: 2026, categoryId: 'c1', userId: 'me' } as MonthlyBudget;

describe('undo tokens', () => {
  beforeAll(() => {
    process.env.JWT_SECRET ??= 'test-secret';
  });

  it('gives the owner their row back', () => {
    expect(readUndoToken(undoToken({ kind: 'budget', row }), 'me')).toEqual({ kind: 'budget', row });
  });

  it('refuses someone else, tampering and session tokens', () => {
    const token = undoToken({ kind: 'budget', row });
    expect(readUndoToken(token, 'them')).toBeNull();
    expect(readUndoToken(`${token}x`, 'me')).toBeNull();
    expect(readUndoToken(jwt.sign({ deleted: { kind: 'budget', row } }, process.env.JWT_SECRET!), 'me')).toBeNull();
  });

  it('is not a session token', () => {
    expect(() => jwt.verify(undoToken({ kind: 'budget', row }), process.env.JWT_SECRET!)).toThrow();
  });
});
