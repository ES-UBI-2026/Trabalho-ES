export class ValidationError extends Error {
  constructor(fields) {
    super('Dados inválidos');
    this.name = 'ValidationError';
    this.fields = fields;
  }
}

export class DuplicateError extends Error {
  constructor(duplicates) {
    super('Possível pedido duplicado');
    this.name = 'DuplicateError';
    this.duplicates = duplicates;
  }
}

export class NotFoundError extends Error {
  constructor(message = 'Não encontrado') {
    super(message);
    this.name = 'NotFoundError';
  }
}
