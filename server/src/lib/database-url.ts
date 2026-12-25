/**
 * The connection string plus the two settings a small shared database server needs. Anything already in the URL wins.
 *
 * Behind a connection pooler: don't keep prepared statements. Prisma writes the columns of a bulk insert in a different
 * order each time, so every one was cached as a new statement and never reused, until the server ran out of memory.
 *
 * Outside production: five connections. Prisma's default is two per processor core, which on a laptop crowds out the live app.
 */
export function databaseUrl(url: string | undefined, env: string | undefined): string | undefined {
  if (!url) return url;
  const extra = [
    /@[^/]*-pooler\./.test(url) && !url.includes('pgbouncer=') && 'pgbouncer=true',
    env !== 'production' && !url.includes('connection_limit=') && 'connection_limit=5&pool_timeout=30',
  ].filter(Boolean);
  return extra.length ? `${url}${url.includes('?') ? '&' : '?'}${extra.join('&')}` : url;
}
