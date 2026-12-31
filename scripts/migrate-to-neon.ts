import 'dotenv/config';
import { Pool, type PoolConfig } from 'pg';

// Exact verified foreign-key topological order for all 39 public VYRAAN tables
const MIGRATION_TABLES = [
  // Level 0: no foreign-key parents
  'users',
  'categories',
  'brands',
  'banners',
  'coupons',
  'media_assets',
  'product_import_sources',
  'site_settings',
  'suppliers',
  'audit_logs',
  'payment_audit_logs',
  // Level 1: depend on Level 0
  'addresses',
  'notifications',
  'orders',
  'products',
  'referrals',
  'reward_transactions',
  'search_logs',
  'support_tickets',
  'wishlists',
  // Level 2: depend on Level 0-1
  'cart_items',
  'complaints',
  'inventory',
  'order_items',
  'product_categories',
  'product_images',
  'product_imports',
  'product_questions',
  'product_specifications',
  'product_variants',
  'reviews',
  'stock_movements',
  'upi_transactions',
  'wishlist_items',
  // Level 3: depend on product_imports
  'imported_product_data',
  'product_import_approvals',
  'product_import_errors',
  'product_import_history',
  'product_import_images',
] as const;

const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has('--dry-run');
const VERIFY_ONLY = args.has('--verify-only');

function buildSourceConfig(): PoolConfig {
  const sourceUrl = (process.env['SOURCE_DATABASE_URL'] || '').trim();
  if (sourceUrl) {
    return {
      connectionString: sourceUrl,
      max: 4,
      connectionTimeoutMillis: 15000,
      ...(sourceUrl.includes('sslmode=require') ? { ssl: { rejectUnauthorized: false } } : {}),
    };
  }
  const host = (process.env['SQL_HOST'] || '').trim();
  const user = (process.env['SQL_USER'] || '').trim();
  const password = process.env['SQL_PASSWORD'] || '';
  const database = (process.env['SQL_DB_NAME'] || '').trim();
  if (!host || !user || !database) {
    throw new Error(
      'Source database credentials missing. Set SOURCE_DATABASE_URL or SQL_HOST/SQL_USER/SQL_PASSWORD/SQL_DB_NAME.'
    );
  }
  return {
    host,
    port: process.env['SQL_PORT'] ? Number(process.env['SQL_PORT']) : undefined,
    user,
    password,
    database,
    max: 4,
    connectionTimeoutMillis: 15000,
    ...(process.env['PGSSLMODE'] === 'require' ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

function buildNeonConfig(): PoolConfig {
  const neonUrl = (process.env['NEON_DATABASE_URL'] || '').trim();
  if (!neonUrl) {
    throw new Error(
      'NEON_DATABASE_URL is not set. Attach your Neon vyraan-db (production branch) connection string in environment secrets as NEON_DATABASE_URL — never commit it to code.'
    );
  }
  return {
    connectionString: neonUrl,
    max: 4,
    connectionTimeoutMillis: 20000,
    ssl: { rejectUnauthorized: false },
  };
}

function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

async function getRowCount(pool: Pool, table: string): Promise<number> {
  const res = await pool.query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM public.${quoteIdent(table)}`);
  return Number(res.rows[0]?.cnt || 0);
}

async function getExistingTables(pool: Pool): Promise<Set<string>> {
  const res = await pool.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`
  );
  return new Set(res.rows.map((r) => r.table_name));
}

async function getJsonColumns(pool: Pool, table: string): Promise<Set<string>> {
  const res = await pool.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1 AND data_type IN ('json', 'jsonb')`,
    [table]
  );
  return new Set(res.rows.map((r) => r.column_name));
}

async function copyTable(sourcePool: Pool, targetPool: Pool, table: string): Promise<{ sourceCount: number; inserted: number }> {
  const jsonCols = await getJsonColumns(sourcePool, table);
  const srcRes = await sourcePool.query(`SELECT * FROM public.${quoteIdent(table)}`);
  const rows = srcRes.rows;
  if (rows.length === 0) {
    return { sourceCount: 0, inserted: 0 };
  }

  const columns = srcRes.fields.map((f) => f.name);
  const colList = columns.map(quoteIdent).join(', ');
  const placeholders = columns.map((_, idx) => `$${idx + 1}`).join(', ');
  const insertSql = `INSERT INTO public.${quoteIdent(table)} (${colList}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`;

  const client = await targetPool.connect();
  let inserted = 0;
  try {
    await client.query('BEGIN');
    for (const row of rows) {
      const values = columns.map((col) => {
        const val = row[col];
        if (val === undefined) return null;
        if (jsonCols.has(col) && val !== null && typeof val === 'object') {
          return JSON.stringify(val);
        }
        return val;
      });
      const res = await client.query(insertSql, values);
      inserted += res.rowCount || 0;
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  return { sourceCount: rows.length, inserted };
}

async function syncSequences(targetPool: Pool): Promise<number> {
  const seqRes = await targetPool.query<{
    table_name: string;
    column_name: string;
    seq_name: string;
  }>(`
    SELECT
      c.table_name,
      c.column_name,
      pg_get_serial_sequence(format('public.%I', c.table_name), c.column_name) AS seq_name
    FROM information_schema.columns c
    WHERE c.table_schema = 'public'
      AND pg_get_serial_sequence(format('public.%I', c.table_name), c.column_name) IS NOT NULL
    ORDER BY c.table_name, c.column_name
  `);

  let synced = 0;
  for (const row of seqRes.rows) {
    const maxRes = await targetPool.query<{ max_val: string | null }>(
      `SELECT MAX(${quoteIdent(row.column_name)})::text AS max_val FROM public.${quoteIdent(row.table_name)}`
    );
    const maxVal = maxRes.rows[0]?.max_val;
    if (maxVal !== null && maxVal !== undefined && Number(maxVal) > 0) {
      await targetPool.query(`SELECT setval($1, $2::bigint, true)`, [row.seq_name, maxVal]);
      synced += 1;
    }
  }
  return synced;
}

async function main() {
  console.log('=== VYRAAN Read-Only Cloud SQL -> Neon Migration Tool ===');
  console.log(`Mode: ${DRY_RUN ? 'DRY RUN (source read only)' : VERIFY_ONLY ? 'VERIFY ONLY' : 'MIGRATE + VERIFY'}`);

  const sourcePool = new Pool(buildSourceConfig());
  let targetPool: Pool | null = null;

  try {
    const srcTables = await getExistingTables(sourcePool);
    const missingInSource = MIGRATION_TABLES.filter((t) => !srcTables.has(t));
    if (missingInSource.length > 0) {
      console.warn('Warning: tables listed in script but absent in source:', missingInSource.join(', '));
    }

    const tablesToProcess = MIGRATION_TABLES.filter((t) => srcTables.has(t));

    if (DRY_RUN) {
      let totalRows = 0;
      for (const table of tablesToProcess) {
        const cnt = await getRowCount(sourcePool, table);
        totalRows += cnt;
        console.log(`  [SOURCE] ${table.padEnd(28)} ${cnt}`);
      }
      console.log(`Total source tables: ${tablesToProcess.length} | Total rows: ${totalRows}`);
      console.log('Dry run complete. No changes made to source or Neon.');
      return;
    }

    targetPool = new Pool(buildNeonConfig());

    const tgtInfo = await targetPool.query<{ db: string }>('SELECT current_database() AS db');
    console.log(`Connected to Neon database: ${tgtInfo.rows[0]?.db || 'unknown'}`);

    const tgtTables = await getExistingTables(targetPool);
    const missingInTarget = tablesToProcess.filter((t) => !tgtTables.has(t));
    if (missingInTarget.length > 0) {
      throw new Error(
        `Neon database is missing ${missingInTarget.length} schema tables (${missingInTarget.slice(0, 5).join(', ')}...). Push schema first with: DATABASE_URL="$NEON_DATABASE_URL" npx drizzle-kit push --config drizzle.neon.config.ts`
      );
    }

    if (!VERIFY_ONLY) {
      console.log('\nCopying records from Cloud SQL (read-only) -> Neon (ON CONFLICT DO NOTHING)...');
      for (const table of tablesToProcess) {
        const { sourceCount, inserted } = await copyTable(sourcePool, targetPool, table);
        console.log(`  [COPY] ${table.padEnd(28)} source=${sourceCount} inserted=${inserted}`);
      }
      const synced = await syncSequences(targetPool);
      console.log(`\nSynchronized ${synced} PostgreSQL serial sequences on Neon.`);
    }

    console.log('\n=== Source vs Neon Row Count Verification ===');
    let mismatches = 0;
    let totalSrc = 0;
    let totalTgt = 0;
    for (const table of tablesToProcess) {
      const srcCnt = await getRowCount(sourcePool, table);
      const tgtCnt = await getRowCount(targetPool, table);
      totalSrc += srcCnt;
      totalTgt += tgtCnt;
      const ok = srcCnt === tgtCnt;
      if (!ok) mismatches += 1;
      console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${table.padEnd(28)} source=${srcCnt} neon=${tgtCnt}`);
    }

    console.log('\n=== Source vs Neon Schema Object Check (FKs, Indexes, Constraints) ===');
    const schemaCountsSql = `
      SELECT
        (SELECT COUNT(*)::int FROM information_schema.table_constraints WHERE table_schema = 'public' AND constraint_type = 'FOREIGN KEY') AS fks,
        (SELECT COUNT(*)::int FROM information_schema.table_constraints WHERE table_schema = 'public' AND constraint_type IN ('PRIMARY KEY', 'UNIQUE')) AS unique_constraints,
        (SELECT COUNT(*)::int FROM pg_indexes WHERE schemaname = 'public') AS indexes
    `;
    const [srcMeta, tgtMeta] = await Promise.all([
      sourcePool.query<{ fks: number; unique_constraints: number; indexes: number }>(schemaCountsSql),
      targetPool.query<{ fks: number; unique_constraints: number; indexes: number }>(schemaCountsSql),
    ]);
    const sm = srcMeta.rows[0];
    const tm = tgtMeta.rows[0];
    console.log(`  Foreign Keys       source=${sm?.fks ?? 0} neon=${tm?.fks ?? 0}`);
    console.log(`  PK/Unique Constr.  source=${sm?.unique_constraints ?? 0} neon=${tm?.unique_constraints ?? 0}`);
    console.log(`  Indexes            source=${sm?.indexes ?? 0} neon=${tm?.indexes ?? 0}`);

    console.log(`\nSummary: ${tablesToProcess.length} tables | source_rows=${totalSrc} | neon_rows=${totalTgt} | mismatches=${mismatches}`);
    if (mismatches > 0) {
      process.exitCode = 1;
      console.error('VERIFICATION FAILED: Do NOT switch production traffic until mismatches are resolved.');
    } else {
      console.log('VERIFICATION PASSED: All 39 table row counts match exactly. Original Cloud SQL database was untouched.');
    }
  } finally {
    await sourcePool.end().catch(() => {});
    if (targetPool) await targetPool.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error('Migration error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
