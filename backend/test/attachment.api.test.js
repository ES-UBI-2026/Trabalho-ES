import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).toString('base64');
const base = { title: 'Com anexo', description: 'Tem um ficheiro.' };
const png = { name: 'ecra.png', type: 'image/png', data: PNG };

// US2 CA4: o pedido guarda o anexo para consulta futura.
test('submeter com anexo: a equipa e o autor veem-no e descarregam-no', async () => {
  const { call, close } = await startApp();
  try {
    const res = await call('POST', '/api/features', { tk: token('CUSTOMER', 'helena'), body: { ...base, attachment: png } });
    assert.equal(res.status, 201);
    const { id } = await res.json();

    const staff = await (await call('GET', '/api/features', { tk: token('PRODUCT_OWNER') })).json();
    assert.deepEqual(staff[0].attachment, { name: 'ecra.png', type: 'image/png', size: 7 });

    for (const who of [token('PRODUCT_OWNER'), token('CUSTOMER', 'helena')]) {
      const file = await call('GET', `/api/features/${id}/attachment`, { tk: who });
      assert.equal(file.status, 200);
      assert.equal(file.headers.get('content-type'), 'image/png');
      assert.match(file.headers.get('content-disposition'), /^attachment; filename="?ecra.png"?$/);
      assert.equal(Buffer.from(await file.arrayBuffer()).toString('base64'), PNG);
    }
  } finally {
    close();
  }
});

test('outro cliente não vê nem descarrega o anexo', async () => {
  const { call, close } = await startApp();
  try {
    const { id } = await (await call('POST', '/api/features', { tk: token('CUSTOMER', 'helena'), body: { ...base, attachment: png } })).json();
    const other = token('CUSTOMER', 'rui');
    assert.equal((await call('GET', `/api/features/${id}/attachment`, { tk: other })).status, 404);
    const list = await (await call('GET', '/api/features', { tk: other })).json();
    assert.equal('attachment' in list[0], false);
  } finally {
    close();
  }
});

test('sem anexo: 404 na descarga e attachment null na lista', async () => {
  const { call, close } = await startApp();
  try {
    const { id } = await (await call('POST', '/api/features', { tk: token('CUSTOMER'), body: base })).json();
    assert.equal((await call('GET', `/api/features/${id}/attachment`, { tk: token('PRODUCT_OWNER') })).status, 404);
    assert.equal((await (await call('GET', '/api/features', { tk: token('PRODUCT_OWNER') })).json())[0].attachment, null);
  } finally {
    close();
  }
});

for (const [label, attachment] of [
  ['tipo não aceite', { name: 'a.exe', type: 'application/x-msdownload', data: PNG }],
  ['conteúdo que não é do tipo dito', { name: 'a.png', type: 'image/png', data: Buffer.from('não sou png').toString('base64') }],
  ['base64 inválido', { name: 'a.png', type: 'image/png', data: '***' }],
  ['mais de 2 MB', { name: 'a.txt', type: 'text/plain', data: Buffer.alloc(2 * 1024 * 1024 + 1, 'a').toString('base64') }],
]) {
  test(`anexo rejeitado: ${label}`, async () => {
    const { call, close, featureRepository } = await startApp();
    try {
      const res = await call('POST', '/api/features', { tk: token('CUSTOMER'), body: { ...base, attachment } });
      assert.equal(res.status, 400);
      assert.ok((await res.json()).fields.attachment);
      assert.equal((await featureRepository.list()).length, 0); // o pedido não fica guardado sem o anexo
    } finally {
      close();
    }
  });
}

test('corpo muito acima de 2 MB: 413 com a mensagem do anexo', async () => {
  const { call, close } = await startApp();
  try {
    const big = { name: 'a.txt', type: 'text/plain', data: Buffer.alloc(4 * 1024 * 1024, 'a').toString('base64') };
    const res = await call('POST', '/api/features', { tk: token('CUSTOMER'), body: { ...base, attachment: big } });
    assert.equal(res.status, 413);
    assert.equal((await res.json()).fields.attachment, 'máximo 2 MB');
  } finally {
    close();
  }
});

test('o nome do ficheiro não consegue partir o cabeçalho', async () => {
  const { call, close } = await startApp();
  try {
    const evil = { ...png, name: 'a"\r\nX-Evil: 1.png' };
    const { id } = await (await call('POST', '/api/features', { tk: token('CUSTOMER'), body: { ...base, attachment: evil } })).json();
    const file = await call('GET', `/api/features/${id}/attachment`, { tk: token('PRODUCT_OWNER') });
    assert.equal(file.headers.get('x-evil'), null);
  } finally {
    close();
  }
});

test('nomes com acentos ou símbolos fora do Latin-1 descarregam bem (sem erro 500)', async () => {
  const { call, close } = await startApp();
  try {
    for (const name of ['relatório.png', '日本.png']) {
      const { id } = await (await call('POST', '/api/features', { tk: token('CUSTOMER'), body: { ...base, title: name, attachment: { ...png, name } } })).json();
      const file = await call('GET', `/api/features/${id}/attachment`, { tk: token('PRODUCT_OWNER') });
      assert.equal(file.status, 200);
      assert.match(decodeURIComponent(file.headers.get('content-disposition')), new RegExp(name));
    }
  } finally {
    close();
  }
});

test('o limite grande só vale para submeter pedidos: nas outras rotas um corpo de 200 kB dá 413', async () => {
  const { call, close } = await startApp();
  try {
    const res = await call('POST', '/api/auth/login', { body: { email: 'a@b.pt', password: 'x'.repeat(200_000) } });
    assert.equal(res.status, 413);
  } finally {
    close();
  }
});
