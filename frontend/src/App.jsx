import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { endSession, makeApi } from './api.js';
import AuthScreens from './Auth.jsx';
import DeveloperFeatures from './DeveloperFeatures.jsx';
import FeatureComments from './FeatureComments.jsx';
import FeatureList from './FeatureList.jsx';
import Milestones from './Milestones.jsx';
import MyRequests from './MyRequests.jsx';
import ProductBacklog from './ProductBacklog.jsx';
import Sidebar from './Sidebar.jsx';
import SubmitFeatureForm from './SubmitFeatureForm.jsx';
import { clearSession, loadSession, saveSession } from './session.js';

// Customer: telemóvel com barra inferior (M5, M2, M11). Os outros perfis: desktop com sidebar.
const CUSTOMER_NAV = [
  { id: 'list', label: 'Pedidos' },
  { id: 'submit', label: 'Submeter' },
  { id: 'mine', label: 'Os meus' },
];

const isTyping = (el) => /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName) || el?.isContentEditable;

function CustomerPortal({ api, user, onLogout }) {
  const [page, setPage] = useState('list');
  const [query, setQuery] = useState('');
  return (
    <div className="mobile">
      <button type="button" className="avatar" aria-label={`Sair (${user.name})`} title={`Sair (${user.name})`} onClick={onLogout}>
        {user.name.charAt(0).toUpperCase()}
      </button>
      <main>
        {page === 'list' && <FeatureList api={api} canVote searchBox query={query} onQuery={setQuery} />}
        {page === 'submit' && <SubmitFeatureForm api={api} onViewMine={() => setPage('mine')} />}
        {page === 'mine' && <MyRequests api={api} onNew={() => setPage('submit')} />}
      </main>
      <nav className="mobile-nav" aria-label="Secções">
        {CUSTOMER_NAV.map((item) => (
          <button key={item.id} type="button" aria-current={page === item.id ? 'page' : undefined} onClick={() => setPage(item.id)}>
            {item.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

function StaffPortal({ api, user, onLogout }) {
  const [page, setPage] = useState('backlog');
  const [detail, setDetail] = useState(null); // pedido aberto no detalhe (M7)
  const [query, setQuery] = useState('');
  const searchRef = useRef(null);

  // "/" põe o foco na pesquisa, como indica o protótipo.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && !isTyping(e.target)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const navigate = (id) => {
    setPage(id);
    setDetail(null);
  };

  function screen() {
    if (detail) return <FeatureComments api={api} feature={detail} backLabel={page === 'portal' ? 'Portal de pedidos' : 'Backlog'} onBack={() => setDetail(null)} />;
    if (page === 'milestones') return <Milestones api={api} />;
    if (page === 'portal') return <FeatureList api={api} title="Portal de pedidos" canVote={false} query={query} onQuery={setQuery} />;
    return user.role === 'PRODUCT_OWNER' ? (
      <ProductBacklog api={api} query={query} onQuery={setQuery} onOpen={setDetail} />
    ) : (
      <DeveloperFeatures api={api} query={query} onQuery={setQuery} onOpen={setDetail} />
    );
  }

  return (
    <div className="shell">
      <Sidebar user={user} page={detail ? 'backlog' : page} onNavigate={navigate} query={query} onQuery={setQuery} searchRef={searchRef} onLogout={onLogout} />
      <main className="content">{screen()}</main>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(loadSession);
  const logout = useCallback(() => {
    clearSession();
    setSession(null);
    endSession().catch(() => {}); // sem ligação, o cookie expira sozinho
  }, []);
  const api = useMemo(() => (session ? makeApi(logout) : null), [session, logout]);

  if (!session) {
    return (
      <AuthScreens
        onSession={(next, remember) => {
          saveSession(next, remember);
          setSession(next);
        }}
      />
    );
  }
  const Portal = session.user.role === 'CUSTOMER' ? CustomerPortal : StaffPortal;
  return <Portal key={session.user.id} api={api} user={session.user} onLogout={logout} />;
}
