// Os ids (pedidos, contas, equipas, sprints) são UUID. Validar antes de os mandar à base de dados: no PostgreSQL
// as colunas são do tipo UUID, e um valor como "x" faz a consulta rebentar (erro 500) em vez de dar 400 ou 404.
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value) => typeof value === 'string' && UUID.test(value);
