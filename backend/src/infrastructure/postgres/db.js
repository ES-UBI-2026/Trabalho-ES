import { readFile } from 'node:fs/promises';
import pg from 'pg';

export const createPool = (connectionString) => new pg.Pool({ connectionString });

// Cria as tabelas se ainda não existirem (o schema.sql usa CREATE TABLE IF NOT EXISTS).
export async function initSchema(pool) {
  const sql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await pool.query(sql);
}
