import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';

const MIGRATION_FILE = resolve(process.cwd(), 'drizzle', '0001_add_fashion_columns.sql');
const args = new Set(process.argv.slice(2));
const EXECUTE = args.has('--execute');

const connectionString = (process.env['DATABASE_URL'] || process.env['NEON_DATABASE_URL'] || '').trim();
if (!connectionString) {
  console.error('Error: Set DATABASE_URL or NEON_DATABASE_URL in the environment first.');
  process.exit(1);
}

const useSsl =
  process.env['PGSSLMODE'] === 'require' ||
  connectionString.includes('sslmode=require') ||
  connectionString.includes('neon.tech');

async function inspectSchema(pool: Pool) {
  const cols = await pool.query<{
    table_name: string;
    column_name: string;
    data_type: string;
    is_nullable: string;
    column_default: string | null;
  }>(`
    SELECT table_name, column_name, data_type, is_nullable, column_default
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND (
        (table_name = 'users' AND column_name = 'style_preference')
        OR (table_name = 'products' AND column_name = 'gender')
      )
    ORDER BY table_name, column_name;
  `);

  const idx = await pool.query<{ indexname: string }>(`
    SELECT indexname
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'products'
      AND indexname = 'products_gender_idx';
  `);

  const counts = await pool.query<{ table_name: string; row_count: string }>(`
    SELECT 'users' AS table_name, COUNT(*)::text AS row_count FROM "public"."users"
    UNION ALL
    SELECT 'products' AS table_name, COUNT(*)::text AS row_count FROM "public"."products"
    UNION ALL
    SELECT 'orders' AS table_name, COUNT(*)::text AS row_count FROM "public"."orders";
  `);

  return { columns: cols.rows, indexes: idx.rows.map((r) => r.indexname), counts: counts.rows };
}

async function main() {
  const pool = new Pool({
    connectionString,
    max: 2,
    connectionTimeoutMillis: 15000,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });

  try {
    const before = await inspectSchema(pool);
    console.log('MODE:', EXECUTE ? 'EXECUTE' : 'DRY-RUN (no changes applied)');
    console.log('BEFORE columns:', JSON.stringify(before.columns));
    console.log('BEFORE indexes:', JSON.stringify(before.indexes));
    console.log('BEFORE row counts:', JSON.stringify(before.counts));

    const sql = readFileSync(MIGRATION_FILE, 'utf8');
    if (!EXECUTE) {
      console.log('\nDry run complete. Re-run with --execute to apply:');
      console.log(sql);
      return;
    }

    await pool.query(sql);

    const after = await inspectSchema(pool);
    console.log('\nMigration applied successfully.');
    console.log('AFTER columns:', JSON.stringify(after.columns));
    console.log('AFTER indexes:', JSON.stringify(after.indexes));
    console.log('AFTER row counts:', JSON.stringify(after.counts));
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Migration check/execution failed:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
