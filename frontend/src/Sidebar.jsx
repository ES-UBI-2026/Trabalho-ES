import { ROLE_TITLE } from './labels.js';

// Itens da barra lateral do protótipo. "soon": ecrã desenhado mas ainda por codificar (Sprint 5).
const MAIN = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'sprint', label: 'Sprint', soon: true },
  { id: 'roadmap', label: 'Roadmap', soon: true },
  { id: 'milestones', label: 'Milestones', roles: ['PRODUCT_OWNER'] },
  { id: 'dashboard', label: 'Dashboard', soon: true },
];
const SECONDARY = [
  { id: 'notifications', label: 'Notificações', soon: true },
  { id: 'portal', label: 'Portal de pedidos' },
];

function NavItem({ item, user, page, onNavigate }) {
  const forbidden = item.roles && !item.roles.includes(user.role);
  const disabled = item.soon || forbidden;
  return (
    <button
      type="button"
      disabled={disabled}
      aria-current={page === item.id ? 'page' : undefined}
      title={item.soon ? 'Disponível no Sprint 5' : forbidden ? 'Só a Product Owner' : undefined}
      onClick={() => onNavigate(item.id)}
    >
      {item.label}
      {item.soon && <small>Sprint 5</small>}
    </button>
  );
}

// Componente "Sidebar" do protótipo: pesquisa ("/" foca-a), navegação, utilizador e Sair.
export default function Sidebar({ user, page, onNavigate, query, onQuery, searchRef, onLogout }) {
  const item = (i) => <NavItem key={i.id} item={i} user={user} page={page} onNavigate={onNavigate} />;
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
        {SECONDARY.map(item)}
      </nav>
      <div className="me">
        <strong>{user.name}</strong>
        <span>{ROLE_TITLE[user.role]}</span>
        <button type="button" className="small" onClick={onLogout}>
          Sair
        </button>
      </div>
    </aside>
  );
}
