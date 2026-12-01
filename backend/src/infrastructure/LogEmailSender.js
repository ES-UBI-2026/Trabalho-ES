// shortcut: não envia emails de verdade, escreve na consola. Trocar por SMTP ou por um serviço de email (mesma interface: send({ to, subject, text })).
export class LogEmailSender {
  async send({ to, subject, text }) {
    console.log(`[email simulado] para ${to} · ${subject}: ${text}`);
  }
}
