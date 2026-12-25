import type { DraftPerson, KnownPerson } from './types';

export const plain = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^@/, '').replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Bot friends keep a per-demo suffix after "~" so handles stay unique. Nobody should ever see it. */
export const cleanHandle = (handle: string | null) => (handle ? handle.split('~')[0] : null);

/** One typo apart: a letter added, dropped, changed or two swapped. */
function oneOff(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

const TIERS: Array<(said: string, name: string, handle: string) => boolean> = [
  (s, n, h) => s === n || s === h,
  (s, n, h) => s === n.split(' ')[0] || s === h.split(' ')[0],
  (s, n) => s.length >= 3 && n.startsWith(s),
  (s, n) => s.length >= 4 && oneOff(s, n.split(' ')[0]),
];

/** Who a spoken name means. Only one best match counts; several equally good ones are for the person to pick. */
export function resolveName(said: string, people: KnownPerson[]): DraftPerson {
  const s = plain(said);
  for (const fits of TIERS) {
    const hits = s ? people.filter((p) => fits(s, plain(p.name), plain(cleanHandle(p.handle) ?? ''))) : [];
    if (hits.length === 1) return { said, status: 'matched', ref: { party: hits[0].party }, candidates: [] };
    if (hits.length > 1) return { said, status: 'ambiguous', ref: null, candidates: hits.map((h) => h.party) };
  }
  return { said, status: 'unknown', ref: null, candidates: [] };
}
