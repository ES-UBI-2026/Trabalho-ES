import { randomUUID } from 'node:crypto';

// Contas reais para os testes de PostgreSQL. Desde o I-13, os ids de utilizador (autor do pedido, votos, membros das
// equipas, comentários, notificações, ajustes e versões) têm chave estrangeira para users(id): um id inventado como
// 'u1' já não entra na base de dados. Cada ficheiro de testes cria as suas contas com uma etiqueta própria e apaga-as
// no fim, com tudo o que ainda aponte para elas.
const emailOf = (tag, key) => `${key}@${tag}.test`;

// Cria uma conta por chave e devolve { chave: id }.
export async function createTestUsers(pool, tag, keys, role = 'CUSTOMER') {
  const ids = {};
  for (const key of keys) {
    const id = randomUUID();
    await pool.query('INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, $5)', [id, `Teste ${key}`, emailOf(tag, key), 'sem-palavra-passe', role]);
    ids[key] = id;
  }
  return ids;
}

// Apaga as contas da etiqueta e os dados que dependem delas (a base de dados recusa apagar uma conta que ainda os tenha).
export async function deleteTestUsers(pool, tag) {
  const { rows } = await pool.query('SELECT id FROM users WHERE email LIKE $1', [`%@${tag}.test`]);
  const ids = rows.map((r) => r.id);
  if (ids.length === 0) return;
  const where = (col) => `${col} = ANY($1::uuid[])`;
  await pool.query(`DELETE FROM features WHERE ${where('submitter_id')}`, [ids]); // votos, comentários, histórico e versões vão em cascata
  await pool.query(`UPDATE features SET assignee_id = NULL WHERE ${where('assignee_id')}`, [ids]);
  await pool.query(`DELETE FROM votes WHERE ${where('user_id')}`, [ids]);
  await pool.query(`DELETE FROM comments WHERE ${where('author_id')}`, [ids]);
  await pool.query(`DELETE FROM priority_adjustments WHERE ${where('user_id')}`, [ids]);
  await pool.query(`DELETE FROM feature_versions WHERE ${where('edited_by')}`, [ids]);
  await pool.query(`DELETE FROM notifications WHERE ${where('user_id')}`, [ids]);
  await pool.query(`DELETE FROM team_members WHERE ${where('user_id')}`, [ids]);
  await pool.query(`DELETE FROM users WHERE ${where('id')}`, [ids]);
}
