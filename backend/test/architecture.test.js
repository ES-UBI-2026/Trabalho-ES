import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';

// Regra de dependência da Clean Architecture (arquitetura.md, secção 1): o domínio e os casos de uso não importam
// a infraestrutura nem o HTTP. Os repositórios, o hasher e o email chegam pelo construtor (ligação em http/app.js).
const FORBIDDEN = /from '\.\.\/(infrastructure|http)\//;

for (const layer of ['domain', 'usecases']) {
  test(`${layer}: não importa infrastructure nem http`, async () => {
    const dir = new URL(`../src/${layer}/`, import.meta.url);
    const offenders = [];
    for (const file of await readdir(dir)) {
      const source = await readFile(new URL(file, dir), 'utf8');
      if (FORBIDDEN.test(source)) offenders.push(file);
    }
    assert.deepEqual(offenders, []);
  });
}
