import { describe, expect, it } from 'vitest';
import { databaseUrl } from './database-url';

const pooled = 'postgresql://u:p@ep-x-pooler.region.aws.neon.tech/db?sslmode=require';
const direct = 'postgresql://u:p@ep-x.region.aws.neon.tech/db';

describe('databaseUrl', () => {
  it('keeps no statements behind a pooler and waits for a sleeping database', () => {
    expect(databaseUrl(pooled, 'production')).toBe(`${pooled}&pgbouncer=true&connect_timeout=15&pool_timeout=20`);
  });
  it('leaves a direct production address alone', () => {
    expect(databaseUrl(direct, 'production')).toBe(direct);
  });
  it('caps connections outside production', () => {
    expect(databaseUrl(direct, undefined)).toBe(`${direct}?connection_limit=5&pool_timeout=30`);
  });
  it('never overrides what the address already says', () => {
    const own = `${pooled}&pgbouncer=false&connection_limit=2&connect_timeout=9&pool_timeout=9`;
    expect(databaseUrl(own, 'development')).toBe(own);
    expect(databaseUrl(undefined, 'production')).toBeUndefined();
  });
});
