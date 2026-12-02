import { createNotification } from '../domain/Planning.js';

// Notification Service: guarda a notificação do utilizador (ecrã "Notificações") e envia-lhe o email.
// Uma notificação ou um email que falhem não impedem a ação que os originou (a atribuição já está guardada).
export class Notifier {
  constructor(notificationRepository, userRepository, emailSender) {
    this.notifications = notificationRepository;
    this.users = userRepository;
    this.email = emailSender;
  }

  async notify({ userId, featureId = null, message }) {
    const notification = createNotification({ userId, featureId, message });
    try {
      await this.notifications.add(notification);
    } catch (err) {
      console.error('Falha ao guardar a notificação:', err.message);
      return null;
    }
    try {
      const user = await this.users.findById(userId);
      // Sem await: um SMTP lento não atrasa a resposta de quem atribuiu ou comentou. Uma falha só se regista.
      if (user) Promise.resolve(this.email.send({ to: user.email, subject: 'RoadFlow: nova notificação', text: message })).catch((err) => console.error('Falha ao enviar o email:', err.message));
    } catch (err) {
      console.error('Falha ao enviar o email:', err.message);
    }
    return notification;
  }

  // Uma decisão sobre um pedido avisa quem o submeteu e os administradores (menos quem a tomou).
  async notifyOutcome({ feature, actorId = null, message }) {
    if (feature.submitterId && feature.submitterId !== actorId) await this.notify({ userId: feature.submitterId, featureId: feature.id, message });
    await this.notifyAdmins({ featureId: feature.id, message, except: [actorId, feature.submitterId] }); // quem submeteu já foi avisado acima
  }

  // O Administrador vê tudo o que acontece, por isso recebe também as atribuições (sem duplicar a do próprio developer).
  async notifyAdmins({ featureId = null, message, except = [] }) {
    try {
      for (const admin of await this.users.listByRole('ADMIN')) {
        if (!except.includes(admin.id)) await this.notify({ userId: admin.id, featureId, message });
      }
    } catch (err) {
      console.error('Falha ao notificar os administradores:', err.message);
    }
  }
}
