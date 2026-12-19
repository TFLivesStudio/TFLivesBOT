import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Pool } from 'pg';
import { loadEnv } from '../config/env';
import { logger } from '../core/logger';
import { createDatabase } from './client';

export async function runMigrations(pool: Pool): Promise<string[]> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS _nori_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const migrationsDir = join(__dirname, 'migrations');
  const files = readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  const appliedRes = await pool.query<{ name: string }>('SELECT name FROM _nori_migrations');
  const applied = new Set(appliedRes.rows.map((r) => r.name));
  const newlyApplied: string[] = [];

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = readFileSync(join(migrationsDir, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO _nori_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      newlyApplied.push(file);
      logger.info('db:migrate', `Migración aplicada: ${file}`);
    } catch (err) {
      await client.query('ROLLBACK');
      logger.error('db:migrate', `Fallo aplicando migración ${file}`, err);
      throw err;
    } finally {
      client.release();
    }
  }

  if (newlyApplied.length === 0) {
    logger.info('db:migrate', 'La base de datos ya está al día (sin migraciones pendientes).');
  }

  return newlyApplied;
}

if (require.main === module) {
  const env = loadEnv();
  const conn = createDatabase(env.DATABASE_URL, env.DB_POOL_MAX);
  runMigrations(conn.pool)
    .then(async () => {
      await conn.close();
      process.exit(0);
    })
    .catch(async (err) => {
      logger.error('db:migrate', 'Error ejecutando migraciones', err);
      await conn.close().catch(() => undefined);
      process.exit(1);
    });
}
