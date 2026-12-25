/**
 * The connection string plus the settings a small shared database server needs. Anything already in the URL wins.
 *
 * Behind a connection pooler: don't keep prepared statements. Prisma writes the columns of a bulk insert in a different
 * order each time, so every one was cached as a new statement and never reused, until the server ran out of memory.
 * The database also sleeps when nobody is around, so the first visitor's request waits for it instead of failing.
 *
 * Outside production: five connections. Prisma's default is two per processor core, which on a laptop crowds out the live app.
 */
export function databaseUrl(url: string | undefined, env: string | undefined): string | undefined {
  if (!url) return url;
  const pooled = /@[^/]*-pooler\./.test(url);
  const local = env !== 'production';
  const settings: Record<string, string> = {
    ...(pooled && { pgbouncer: 'true', connect_timeout: '15', pool_timeout: '20' }),
    ...(local && { connection_limit: '5', pool_timeout: '30' }),
  };
  const extra = Object.entries(settings).filter(([key]) => !new RegExp(`[?&]${key}=`).test(url));
  return extra.length ? `${url}${url.includes('?') ? '&' : '?'}${extra.map(([k, v]) => `${k}=${v}`).join('&')}` : url;
}
