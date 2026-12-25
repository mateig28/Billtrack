import { describe, expect, it } from 'vitest';
import { simplifyDebts, splitAmount } from '../engine/shared';
import {
  botDelayMs, botDisputes, botRepayment, handleProblem, makeFriendCode, nextBillDate, normaliseFriendCode, paymentLinksSchema, publicHandle, readPaymentLinks, suggestHandle, validIban,
} from './rules';

describe('handles', () => {
  it('accepts ordinary handles', () => {
    for (const h of ['abc', 'alex.rivera', 'leo_b', 'a'.repeat(24)]) expect(handleProblem(h)).toBeNull();
  });
  it('rejects bad shapes and reserved words', () => {
    for (const h of ['ab', 'a'.repeat(25), 'Alex', 'a b c', '.alex', 'alex.', 'al..ex', 'demo~1', 'admin', 'support', 'vireo', 'vireo.team', 'vi.reo']) expect(handleProblem(h), h).not.toBeNull();
  });
  it('hides the demo suffix', () => {
    expect(publicHandle('mara.io~a1b2c3')).toBe('mara.io');
    expect(publicHandle('mara.io')).toBe('mara.io');
    expect(publicHandle(null)).toBeNull();
  });
  it('suggests from a name', () => {
    expect(suggestHandle('Alex Rivera')).toBe('alex.rivera');
    expect(suggestHandle('Ștefan Ionuț')).toBe('stefan.ionut');
    expect(suggestHandle('Al')).toBe('al.money');
    expect(suggestHandle('Admin')).toBe('');
    expect(suggestHandle('  ')).toBe('');
  });
});

describe('friend codes', () => {
  it('makes codes it can read back', () => {
    for (let i = 0; i < 50; i++) {
      const code = makeFriendCode();
      expect(code).toMatch(/^VR-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{2}$/);
      expect(normaliseFriendCode(code)).toBe(code);
    }
  });
  it('reads links and sloppy typing', () => {
    expect(normaliseFriendCode('https://x.test/add/VR-7K2M-Q9?ref=1')).toBe('VR-7K2M-Q9');
    expect(normaliseFriendCode(' vr7k2mq9 ')).toBe('VR-7K2M-Q9');
    expect(normaliseFriendCode('VR-7K2M')).toBeNull();
    expect(normaliseFriendCode('hello')).toBeNull();
  });
});

describe('payment links', () => {
  it('strips pasted addresses and spaces', () => {
    expect(paymentLinksSchema.parse({ revolut: 'https://revolut.me/alexr', paypal: 'paypal.me/AlexR/', iban: 'ro49 aaaa 1b31 0075 9384 0000' })).toEqual({ revolut: 'alexr', paypal: 'AlexR', iban: 'RO49AAAA1B31007593840000' });
  });
  it('refuses junk', () => {
    expect(paymentLinksSchema.safeParse({ paypal: 'a b?' }).success).toBe(false);
    expect(paymentLinksSchema.safeParse({ iban: 'RO00AAAA1B31007593840000' }).success).toBe(false);
    expect(validIban('GB82WEST12345698765432')).toBe(true);
  });
  it('keeps only filled fields', () => {
    expect(readPaymentLinks({ revolut: '', iban: 'X', other: 1 })).toEqual({ iban: 'X' });
    expect(readPaymentLinks(null)).toEqual({});
  });
});

describe('test friends', () => {
  it('react after a stable delay in range', () => {
    const ms = botDelayMs('abc', 2, 6);
    expect(ms).toBe(botDelayMs('abc', 2, 6));
    expect(ms).toBeGreaterThanOrEqual(2000);
    expect(ms).toBeLessThanOrEqual(6000);
  });
  it('dispute about one split in five', () => {
    const n = Array.from({ length: 1000 }, (_, i) => botDisputes(`e${i}`, 'bot')).filter(Boolean).length;
    expect(n).toBeGreaterThan(140);
    expect(n).toBeLessThan(260);
  });
  it('pay in full when punctual, in part when chaotic', () => {
    expect(botRepayment('punctual', 40, 'k').amount).toBe(40);
    expect(botRepayment(null, 40, 'k').amount).toBe(40);
    expect(botRepayment('chaotic', 40, 'k').amount).toBe(16);
    expect(botRepayment('chaotic', 4, 'k').amount).toBe(4);
    expect(botRepayment('chaotic', 5.5, 'k').amount).toBeLessThanOrEqual(5.5);
  });
});

describe('repeating bills', () => {
  it('moves a month on, respecting short months', () => {
    const jan = nextBillDate(new Date('2027-01-31T12:00:00Z'), 31);
    expect(jan.toISOString().slice(0, 10)).toBe('2027-02-28');
    expect(nextBillDate(jan, 31).toISOString().slice(0, 10)).toBe('2027-03-31');
    expect(nextBillDate(new Date('2026-12-05T12:00:00Z'), 5).toISOString().slice(0, 10)).toBe('2027-01-05');
  });
});

describe('splits as the app uses them', () => {
  it('spreads tax and tip over receipt items', () => {
    const shares = splitAmount({ method: 'items', total: 33, payer: 'a', parties: ['a', 'b'], items: [{ name: 'Pizza', amount: 20, parties: ['a', 'b'] }, { name: 'Wine', amount: 10, parties: ['b'] }] });
    expect(shares).toEqual({ a: 11, b: 22 });
  });
  it('settles a triangle in one payment', () => {
    expect(simplifyDebts({ a: -10, b: 0, c: 10 })).toEqual([{ from: 'a', to: 'c', amount: 10 }]);
  });
});
