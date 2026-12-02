import { test } from 'node:test';
import assert from 'node:assert/strict';
import nodemailer from 'nodemailer';
import { SmtpEmailSender } from '../src/infrastructure/SmtpEmailSender.js';

// jsonTransport monta a mensagem de email a sério mas não usa a rede.
test('o email é montado com o remetente, o destinatário, o assunto e o texto', async () => {
  const transport = nodemailer.createTransport({ jsonTransport: true });
  const sent = [];
  const original = transport.sendMail.bind(transport);
  transport.sendMail = async (m) => {
    const info = await original(m);
    sent.push(JSON.parse(info.message));
    return info;
  };

  await new SmtpEmailSender({ from: 'RoadFlow <no-reply@roadflow.pt>', transport }).send({ to: 'helena@roadflow.pt', subject: 'RoadFlow: repor a palavra-passe', text: 'Abra a ligação' });

  assert.equal(sent.length, 1);
  assert.equal(sent[0].subject, 'RoadFlow: repor a palavra-passe');
  assert.equal(sent[0].text, 'Abra a ligação');
  assert.deepEqual(sent[0].to, [{ address: 'helena@roadflow.pt', name: '' }]);
  assert.deepEqual(sent[0].from, { address: 'no-reply@roadflow.pt', name: 'RoadFlow' });
});

test('se o servidor SMTP recusar, o erro sobe (quem chama decide o que fazer)', async () => {
  const transport = { sendMail: async () => { throw new Error('535 autenticação recusada'); } };
  await assert.rejects(() => new SmtpEmailSender({ from: 'a@b.pt', transport }).send({ to: 'x@y.pt', subject: 's', text: 't' }), /autenticação recusada/);
});

test('sem utilizador não se configura autenticação, e com utilizador sim', () => {
  const plain = new SmtpEmailSender({ host: 'localhost', port: 1025, from: 'a@b.pt' });
  assert.equal(plain.transport.options.auth, undefined);
  const auth = new SmtpEmailSender({ host: 'smtp.exemplo.pt', port: 587, user: 'eu', pass: 'segredo', from: 'a@b.pt' });
  assert.deepEqual(auth.transport.options.auth, { user: 'eu', pass: 'segredo' });
  assert.equal(auth.transport.options.secure, false);
});
