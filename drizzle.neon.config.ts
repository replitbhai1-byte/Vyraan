import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const databaseUrl = (process.env['NEON_DATABASE_URL'] || process.env['DATABASE_URL'] || '').trim();
if (!databaseUrl) {
  throw new Error('Set NEON_DATABASE_URL or DATABASE_URL before running drizzle-kit push for Neon.');
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    url: databaseUrl,
  },
  verbose: true,
});
