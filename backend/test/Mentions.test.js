import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findMentions } from '../src/domain/Mentions.js';

const people = [
  { id: 'ana', name: 'Ana' },
  { id: 'anamaria', name: 'Ana Maria' },
  { id: 'tiago', name: 'Tiago Silva' },
  { id: 'jose', name: 'José' },
];
const ids = (text) => findMentions(text, people).map((m) => m.id).sort();

test('US7 CA2: "@Nome" menciona quem tem esse nome, sem olhar a maiúsculas', () => {
  assert.deepEqual(ids('Olá @Tiago Silva, vês isto?'), ['tiago']);
  assert.deepEqual(ids('olá @tiago silva!'), ['tiago']);
  assert.deepEqual(findMentions('@Tiago Silva', people), [{ id: 'tiago', name: 'Tiago Silva' }]);
});

test('vários nomes no mesmo comentário, e o mesmo nome duas vezes só conta uma', () => {
  assert.deepEqual(ids('@Ana e @José, falem com @Tiago Silva'), ['ana', 'jose', 'tiago']);
  assert.deepEqual(ids('@José, @José outra vez'), ['jose']);
});

test('o nome tem de ser inteiro: "@Anabela" não menciona a Ana, e "@Ana Maria" não menciona também a Ana', () => {
  assert.deepEqual(ids('olá @Anabela'), []);
  assert.deepEqual(ids('olá @Ana Maria'), ['anamaria']);
  assert.deepEqual(ids('@Ana Maria e @Ana'), ['ana', 'anamaria']);
});

test('sem "@" ou com o "@" colado a outra palavra não há menção, e os acentos contam', () => {
  assert.deepEqual(ids('Tiago Silva sabe'), []);
  assert.deepEqual(ids('email@Ana'), []); // "@" a meio de uma palavra
  assert.deepEqual(ids('@Jose'), []); // sem o acento é outro nome
  assert.deepEqual(ids('@José.'), ['jose']); // pontuação a seguir não impede
});

test('nomes com caracteres especiais não partem a pesquisa', () => {
  const odd = [{ id: 'x', name: 'Zé (QA) [1]' }, { id: 'y', name: 'A.B' }];
  assert.deepEqual(findMentions('olá @Zé (QA) [1] e @A.B', odd).map((m) => m.id).sort(), ['x', 'y']);
  assert.deepEqual(findMentions('@AxB', odd), []); // o "." não é um caractere qualquer
});
