import { useList } from './useFeatures.js';
import { timeAgo } from './time.js';

// Notificações do próprio utilizador (Notification Service): a atribuição de um pedido chega aqui e por email.
export default function Notifications({ api, onChange }) {
  const { items, setItems, error, reload } = useList(api.listNotifications);

  async function markRead(notification) {
    try {
      const { status } = await api.markNotificationRead(notification.id);
      if (status !== 204) return;
      setItems((data) => ({ unread: Math.max(data.unread - 1, 0), items: data.items.map((n) => (n.id === notification.id ? { ...n, readAt: new Date().toISOString() } : n)) }));
      onChange?.();
    } catch {
      // sem ligação: a notificação continua por ler
    }
  }

  if (error) {
    return (
      <div className="state" role="alert">
        <p>Não foi possível carregar as notificações.</p>
        <button type="button" onClick={reload}>
          Tentar novamente
        </button>
      </div>
    );
  }
  if (items === null) return <p className="state">A carregar notificações…</p>;

  return (
    <section>
      <h2>Notificações</h2>
      {items.items.length === 0 ? (
        <div className="state">
          <p>Ainda não há notificações.</p>
          <p className="muted">Quando lhe atribuírem um pedido, aparece aqui.</p>
        </div>
      ) : (
        <ul className="rows">
          {items.items.map((n) => (
            <li key={n.id} className={n.readAt ? 'read' : 'unread'}>
              <div className="body">
                <strong>{n.message}</strong>
                <span className="muted">
                  {timeAgo(n.createdAt)} · {n.readAt ? 'lida' : 'por ler'}
                </span>
              </div>
              {!n.readAt && (
                <button type="button" className="small" aria-label={`Marcar como lida: ${n.message}`} onClick={() => markRead(n)}>
                  Marcar como lida
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
