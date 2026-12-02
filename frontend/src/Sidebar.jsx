import { initials, ROLE_TITLE } from './labels.js';
import UserMenu from './UserMenu.jsx';

// Itens da barra lateral do protótipo. "soon": ecrã desenhado mas ainda por codificar (Sprint 5).
const MAIN = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'sprint', label: 'Sprint', roles: ['PRODUCT_OWNER'], only: 'Só a Product Owner' },
  { id: 'roadmap', label: 'Roadmap' },
  { id: 'milestones', label: 'Milestones', roles: ['PRODUCT_OWNER'], only: 'Só a Product Owner' },
  { id: 'dashboard', label: 'Dashboard', roles: ['SCRUM_MASTER'], only: 'Só o Scrum Master' },
];
const SECONDARY = [
  { id: 'notifications', label: 'Notificações' },
  { id: 'portal', label: 'Portal de pedidos' },
  // Só aparecem ao Administrador, que faz tudo, incluindo submeter pedidos como um Cliente.
  { id: 'submit', label: 'Novo pedido', adminOnly: true },
  { id: 'mine', label: 'Os meus pedidos', adminOnly: true },
  { id: 'admin', label: 'Administração', adminOnly: true },
];

function NavItem({ item, user, page, onNavigate, unread = 0 }) {
  const forbidden = item.roles && !item.roles.includes(user.role) && user.role !== 'ADMIN'; // o Administrador tem acesso a tudo
  if (forbidden) return null; // um item que o perfil não pode abrir não aparece (antes ficava cinzento, como se estivesse avariado)
  const disabled = item.soon;
  return (
    <button
      type="button"
      disabled={disabled}
      aria-current={page === item.id ? 'page' : undefined}
      title={item.soon ? 'Disponível no Sprint 5' : undefined}
      onClick={() => onNavigate(item.id)}
    >
      {item.label}
      {item.soon && <small>Sprint 5</small>}
      {item.id === 'notifications' && unread > 0 && (
        <small className="badge" aria-label={`${unread} por ler`}>
          {unread}
        </small>
      )}
    </button>
  );
}

// Componente "Sidebar" do protótipo: pesquisa ("/" foca-a), navegação, utilizador e Sair.
export default function Sidebar({ user, page, onNavigate, query, onQuery, searchRef, onLogout, unread = 0 }) {
  const item = (i) => <NavItem key={i.id} item={i} user={user} page={page} onNavigate={onNavigate} unread={unread} />;
  return (
    <aside className="sidebar">
      <div className="brand">RoadFlow</div>
      <div className="search">
        <input ref={searchRef} type="search" aria-label="Pesquisar" placeholder="Pesquisar" value={query} onChange={(e) => onQuery(e.target.value)} />
        <kbd aria-hidden="true">/</kbd>
      </div>
      <nav aria-label="Secções">
        {MAIN.map(item)}
        <hr />
        {SECONDARY.filter((i) => !i.adminOnly || user.role === 'ADMIN').map(item)}
      </nav>
      <div className="me">
        <UserMenu user={user} onProfile={() => onNavigate('me')} onLogout={onLogout} className="me-trigger">
          <span className="avatar-circle" aria-hidden="true">
            {initials(user.name)}
          </span>
          <span className="me-text">
            <strong>{user.name}</strong>
            <span>{ROLE_TITLE[user.role]}</span>
          </span>
        </UserMenu>
      </div>
    </aside>
  );
}
