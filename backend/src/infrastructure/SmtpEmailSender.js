import nodemailer from 'nodemailer';

// Envio de email a sério por SMTP (mesma interface do LogEmailSender: send({ to, subject, text })).
// "transport": só para testes (por exemplo, nodemailer.createTransport({ jsonTransport: true }), que não usa a rede).
export class SmtpEmailSender {
  constructor({ host, port = 587, secure = false, user, pass, from, transport }) {
    this.from = from;
    this.transport = transport ?? nodemailer.createTransport({ host, port, secure, auth: user ? { user, pass } : undefined });
  }

  async send({ to, subject, text }) {
    await this.transport.sendMail({ from: this.from, to, subject, text });
  }
}
