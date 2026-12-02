import { useList } from './useFeatures.js';
import { timeAgo } from './time.js';
import Loading from './Loading.jsx';

// shortcut: o tipo (aprovado/rejeitado) lê-se da mensagem, porque a notificação não guarda tipo; passar a campo se houver mais tipos.
const tone = (message) => (/ foi aprovado/.test(message) ? 'ok' : / foi rejeitado/.test(message) ? 'bad' : null);

// Notificações do próprio utilizador (Notification Service): a atribuição de um pedido chega aqui e por email.
// onOpen (a equipa): abre o pedido da notificação, onde se responde ao comentário.
export default function Notifications({ api, onChange, onOpen }) {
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
  if (items === null) return <Loading label="A carregar notificações…" />;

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
            <li key={n.id} className={`${n.readAt ? 'read' : 'unread'} ${tone(n.message) ? `tone-${tone(n.message)}` : ''}`}>
              <div className="body">
                <strong>
                  {tone(n.message) && <span className={`tag tag-${tone(n.message)}`}>{tone(n.message) === 'ok' ? 'Aprovado' : 'Rejeitado'}</span>}
                  {n.message}
                </strong>
                <p className="muted">
                  {timeAgo(n.createdAt)} · {n.readAt ? 'lida' : 'por ler'}
                </p>
              </div>
              {onOpen && n.featureId && (
                <button type="button" className="small" onClick={() => onOpen(n)}>
                  Abrir pedido
                </button>
              )}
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
