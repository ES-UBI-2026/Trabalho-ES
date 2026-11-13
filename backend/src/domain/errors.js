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

// O pedido existe, mas o estado em que está não permite a operação.
export class InvalidStateError extends Error {
  constructor(message = 'Estado inválido para esta operação') {
    super(message);
    this.name = 'InvalidStateError';
  }
}

// Ecrã "Criar conta": o email já tem conta.
export class EmailTakenError extends Error {
  constructor() {
    super('Já existe uma conta com este email');
    this.name = 'EmailTakenError';
  }
}

// Ecrã "Entrar": mensagem única para email ou palavra-passe errados (não revela qual dos dois falhou).
export class InvalidCredentialsError extends Error {
  constructor() {
    super('Email ou palavra-passe incorretos');
    this.name = 'InvalidCredentialsError';
  }
}
