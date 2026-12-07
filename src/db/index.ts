import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

export function isSqlConfigured(): boolean {
  return Boolean(process.env.SQL_HOST && process.env.SQL_USER && process.env.SQL_DB_NAME);
}

const sqlEnabled = isSqlConfigured();

export const pool = sqlEnabled
  ? new Pool({
      host: process.env.SQL_HOST!,
      user: process.env.SQL_USER!,
      password: process.env.SQL_PASSWORD!,
      database: process.env.SQL_DB_NAME!,
      port: 5432,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    })
  : (null as unknown as Pool);

if (sqlEnabled && pool) {
  pool.on('error', (err) => {
    console.error('[pg pool] Unexpected idle client error:', err);
  });
}

export const db = sqlEnabled
  ? drizzle(pool, { schema })
  : (null as unknown as ReturnType<typeof drizzle<typeof schema>>);
