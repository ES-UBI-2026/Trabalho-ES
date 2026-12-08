import { readFile } from 'node:fs/promises';
import pg from 'pg';

export const createPool = (connectionString) => new pg.Pool({ connectionString });

const SCHEMA_LOCK = 4242001; // identificador arbitrário do bloqueio de arranque

// Cria as tabelas se ainda não existirem (o schema.sql usa IF NOT EXISTS).
// O bloqueio serializa arranques simultâneos (duas instâncias ou testes em paralelo), que de outra
// forma chocam ao criar as mesmas tabelas.
// shortcut: o bloqueio não protege consultas em curso (o ALTER TABLE pode dar "deadlock detected"), por isso os testes
// correm um ficheiro de cada vez (--test-concurrency=1); com várias instâncias, passar a migrações versionadas.
export async function initSchema(pool) {
  const sql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  const client = await pool.connect();
  // Os avisos do esquema (por exemplo, uma chave estrangeira que ficou por criar, I-13) aparecem na consola do arranque.
  const warn = (msg) => msg.severity === 'WARNING' && console.warn(`PostgreSQL: ${msg.message}`);
  client.on('notice', warn);
  try {
    await client.query('SELECT pg_advisory_lock($1)', [SCHEMA_LOCK]);
    await client.query(sql);
  } finally {
    client.off('notice', warn);
    await client.query('SELECT pg_advisory_unlock($1)', [SCHEMA_LOCK]).catch(() => {});
    client.release();
  }
}
