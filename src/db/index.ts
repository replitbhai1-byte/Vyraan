import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const POOL_DEFAULTS: Pick<
  PoolConfig,
  'max' | 'idleTimeoutMillis' | 'connectionTimeoutMillis' | 'keepAlive' | 'keepAliveInitialDelayMillis' | 'allowExitOnIdle'
> = {
  max: 10,
  idleTimeoutMillis: 15000,
  connectionTimeoutMillis: 15000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
  allowExitOnIdle: false,
};

const TRANSIENT_PG_CODES = new Set([
  'ECONNRESET',
  'EPIPE',
  'ETIMEDOUT',
  'ENOTFOUND',
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08003', // connection_does_not_exist
  '08006', // connection_failure
]);

function isTransientDisconnectError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { message?: string; code?: string };
  const code = typeof e.code === 'string' ? e.code : '';
  if (code && TRANSIENT_PG_CODES.has(code)) return true;
  const msg = typeof e.message === 'string' ? e.message.toLowerCase() : '';
  return (
    msg.includes('connection terminated unexpectedly') ||
    msg.includes('connection terminated') ||
    msg.includes('socket hang up') ||
    msg.includes('server closed the connection unexpectedly')
  );
}

function buildPoolConfig(): PoolConfig {
  const databaseUrl = (process.env['DATABASE_URL'] || '').trim();
  const useSsl =
    process.env['PGSSLMODE'] === 'require' ||
    databaseUrl.includes('sslmode=require');

  // Preserve Cloud SQL discrete env vars first (AI Studio runtime), otherwise support standard DATABASE_URL
  if (process.env['SQL_HOST'] && process.env['SQL_DB_NAME']) {
    return {
      host: process.env['SQL_HOST'],
      port: process.env['SQL_PORT'] ? Number(process.env['SQL_PORT']) : undefined,
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      ...POOL_DEFAULTS,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    };
  }

  if (databaseUrl) {
    return {
      connectionString: databaseUrl,
      ...POOL_DEFAULTS,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    };
  }

  return {
    host: process.env['SQL_HOST'],
    user: process.env['SQL_USER'],
    password: process.env['SQL_PASSWORD'],
    database: process.env['SQL_DB_NAME'],
    ...POOL_DEFAULTS,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      const code = (err as { code?: string })?.code;
      const detail = err instanceof Error ? err.message : String(err);
      if (isTransientDisconnectError(err)) {
        // pg.Pool automatically removes the closed idle client and reconnects on the next query.
        console.warn(
          `[db] Idle SQL client disconnected (${code || detail}). Pool will reconnect automatically.`
        );
        return;
      }
      console.error(`[db] Unexpected SQL pool error (${code || 'unknown'}): ${detail}`);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
