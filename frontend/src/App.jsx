import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { endSession, makeApi } from './api.js';
import AuthScreens from './Auth.jsx';
import Dashboard from './Dashboard.jsx';
import DeveloperFeatures from './DeveloperFeatures.jsx';
import FeatureComments from './FeatureComments.jsx';
import FeatureList from './FeatureList.jsx';
import Milestones from './Milestones.jsx';
import Notifications from './Notifications.jsx';
import Roadmap from './Roadmap.jsx';
import SprintBacklog from './SprintBacklog.jsx';
import MyRequests from './MyRequests.jsx';
import ProductBacklog from './ProductBacklog.jsx';
import Profile from './Profile.jsx';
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

function StaffPortal({ api, user, onLogout, unread, onNotificationsChange }) {
  const [page, setPage] = useState('backlog');
  const [detail, setDetail] = useState(null); // pedido aberto no detalhe (M7)
  const [profile, setProfile] = useState(null); // perfil aberto a partir de uma menção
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
    setProfile(null);
  };

  function screen() {
    if (profile) return <Profile api={api} id={profile} onBack={() => setProfile(null)} />; // voltar mostra o detalhe onde estava
    if (detail) {
      return (
        <FeatureComments
          api={api}
          feature={detail}
          backLabel={page === 'portal' ? 'Portal de pedidos' : 'Backlog'}
          onBack={() => setDetail(null)}
          canAdvance={user.role === 'SOFTWARE_DEVELOPER'}
          canLink={user.role === 'SOFTWARE_DEVELOPER' || user.role === 'PRODUCT_OWNER'}
          onChange={setDetail}
          onOpenProfile={setProfile}
        />
      );
    }
    if (page === 'dashboard') return <Dashboard api={api} />;
    if (page === 'sprint') return <SprintBacklog api={api} />;
    if (page === 'roadmap') return <Roadmap api={api} />;
    if (page === 'notifications') return <Notifications api={api} onChange={onNotificationsChange} />;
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
      <Sidebar user={user} page={detail ? 'backlog' : page} onNavigate={navigate} query={query} onQuery={setQuery} searchRef={searchRef} onLogout={onLogout} unread={unread} />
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

  // Notificações por ler (a equipa): vê-se o total na sidebar. Atualiza ao abrir, ao voltar ao separador e depois de marcar como lida.
  const [unread, setUnread] = useState(0);
  const staff = session && session.user.role !== 'CUSTOMER';
  const refreshUnread = useCallback(async () => {
    try {
      const { status, body } = await api.listNotifications();
      if (status === 200) setUnread(Number(body?.unread) || 0);
    } catch {
      // sem ligação: fica o último total
    }
  }, [api]);
  useEffect(() => {
    if (!staff) return undefined;
    refreshUnread();
    window.addEventListener('focus', refreshUnread);
    return () => window.removeEventListener('focus', refreshUnread);
  }, [staff, refreshUnread]);

  // O cookie é partilhado entre separadores: se entretanto entrou outra conta noutro separador, este deixa de mostrar
  // a conta antiga (as ações passariam a ser da nova) e volta ao ecrã Entrar. Verifica-se ao abrir e ao voltar ao separador.
  useEffect(() => {
    if (!session) return undefined;
    const check = async () => {
      try {
        const { status, body } = await api.me();
        if (status === 200 && body?.user?.id && body.user.id !== session.user.id) setSession(null);
      } catch {
        // sem ligação: não se muda nada
      }
    };
    const onVisible = () => document.visibilityState === 'visible' && check();
    check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [api, session]);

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
  return <Portal key={session.user.id} api={api} user={session.user} onLogout={logout} unread={unread} onNotificationsChange={refreshUnread} />;
}
