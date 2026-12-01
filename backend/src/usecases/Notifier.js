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
      if (user) await this.email.send({ to: user.email, subject: 'RoadFlow: nova notificação', text: message });
    } catch (err) {
      console.error('Falha ao enviar o email:', err.message);
    }
    return notification;
  }
}
