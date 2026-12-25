import { describe, expect, it } from 'vitest';
import { databaseUrl } from './database-url';

const pooled = 'postgresql://u:p@ep-x-pooler.region.aws.neon.tech/db?sslmode=require';
const direct = 'postgresql://u:p@ep-x.region.aws.neon.tech/db';

describe('databaseUrl', () => {
  it('keeps no statements behind a pooler', () => {
    expect(databaseUrl(pooled, 'production')).toBe(`${pooled}&pgbouncer=true`);
  });
  it('leaves a direct production address alone', () => {
    expect(databaseUrl(direct, 'production')).toBe(direct);
  });
  it('caps connections outside production', () => {
    expect(databaseUrl(direct, undefined)).toBe(`${direct}?connection_limit=5&pool_timeout=30`);
  });
  it('never overrides what the address already says', () => {
    const own = `${pooled}&pgbouncer=false&connection_limit=2`;
    expect(databaseUrl(own, 'development')).toBe(own);
    expect(databaseUrl(undefined, 'production')).toBeUndefined();
  });
});
