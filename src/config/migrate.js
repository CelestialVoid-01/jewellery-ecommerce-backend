import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool } from './database.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, '../../../database/migrations');
const SEEDS_DIR = path.resolve(__dirname, '../../../database/seeds');

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id SERIAL PRIMARY KEY,
      filename VARCHAR(255) UNIQUE NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

async function runSqlFiles(dir, trackMigrations = false) {
  const client = await pool.connect();
  try {
    if (trackMigrations) {
      await ensureMigrationsTable(client);
    }

    const files = (await fs.readdir(dir))
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      if (trackMigrations) {
        const { rows } = await client.query(
          'SELECT 1 FROM schema_migrations WHERE filename = $1',
          [file]
        );
        if (rows.length > 0) {
          console.log(`Skipping already applied migration: ${file}`);
          continue;
        }
      }

      const sql = await fs.readFile(path.join(dir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        if (trackMigrations) {
          await client.query(
            'INSERT INTO schema_migrations (filename) VALUES ($1)',
            [file]
          );
        }
        await client.query('COMMIT');
        console.log(`Applied: ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Failed on ${file}: ${err.message}`);
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
}

const mode = process.argv[2] || 'migrate';

if (mode === 'seed') {
  await runSqlFiles(SEEDS_DIR, false);
} else {
  await runSqlFiles(MIGRATIONS_DIR, true);
}
