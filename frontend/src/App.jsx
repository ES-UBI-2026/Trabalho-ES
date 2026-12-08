import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { endSession, makeApi } from './api.js';
import AuthScreens from './Auth.jsx';
import Admin from './Admin.jsx';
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
import MyProfile from './MyProfile.jsx';
import Profile from './Profile.jsx';
import Sidebar, { canOpen } from './Sidebar.jsx';
import { clearHash, useHashRoute } from './useHashRoute.js';
import SubmitFeatureForm from './SubmitFeatureForm.jsx';
import UserMenu from './UserMenu.jsx';
import { initials } from './labels.js';
import { clearLegacySession } from './session.js';
import Loading from './Loading.jsx';

// Customer: o mesmo portal (M5, M2, M11) no telemóvel, com barra inferior, e no computador, com a barra de secções em cima.
// Os outros perfis: desktop com sidebar.
const CUSTOMER_NAV = [
  { id: 'list', label: 'Pedidos' },
  { id: 'submit', label: 'Submeter' },
  { id: 'mine', label: 'Os meus' },
  { id: 'notifications', label: 'Avisos' },
];

const CUSTOMER_PAGES = [...CUSTOMER_NAV.map((item) => item.id), 'me'];

const isTyping = (el) => /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName) || el?.isContentEditable;

function CustomerPortal({ api, user, onLogout, unread, onNotificationsChange }) {
  const [route, go] = useHashRoute();
  const page = CUSTOMER_PAGES.includes(route.page) ? route.page : 'list';
  const setPage = (id) => go({ page: id });
  const [query, setQuery] = useState('');
  return (
    <div className="mobile">
      <UserMenu user={user} onProfile={() => setPage('me')} onLogout={onLogout} className="avatar">
        <span className="avatar-circle" aria-hidden="true">
          {initials(user.name)}
        </span>
        <span className="avatar-name" aria-hidden="true">
          {user.name}
        </span>
      </UserMenu>
      <main>
        {page === 'list' && <FeatureList api={api} canVote searchBox query={query} onQuery={setQuery} />}
        {page === 'submit' && <SubmitFeatureForm api={api} onViewMine={() => setPage('mine')} />}
        {page === 'mine' && <MyRequests api={api} onNew={() => setPage('submit')} />}
        {page === 'me' && <MyProfile api={api} />}
        {page === 'notifications' && <Notifications api={api} onChange={onNotificationsChange} />}
      </main>
      <nav className="mobile-nav" aria-label="Secções">
        {CUSTOMER_NAV.map((item) => (
          <button key={item.id} type="button" aria-current={page === item.id ? 'page' : undefined} onClick={() => setPage(item.id)}>
            {item.label}
            {item.id === 'notifications' && unread > 0 && ` (${unread})`}
          </button>
        ))}
      </nav>
    </div>
  );
}

function StaffPortal({ api, user, onLogout, unread, onNotificationsChange }) {
  // O ecrã, o pedido aberto no detalhe (M7) e o perfil aberto a partir de uma menção estão no endereço (#/...).
  const [route, go] = useHashRoute();
  const page = canOpen(route.page, user.role) ? route.page : 'backlog'; // um ecrã que o perfil não pode abrir mostra o backlog
  const profile = route.profile;
  const [detail, setDetail] = useState(null);
  const detailId = detail ? String(detail.id) : null;
  const showDetail = route.feature != null && detailId === route.feature;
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

  const navigate = (id) => go({ page: id });
  const openDetail = (feature) => {
    setDetail(feature);
    go({ page, feature: feature.id });
  };

  const findFeature = useCallback(
    async (id) => {
      const { status, body } = await api.listFeatures();
      return status === 200 ? (Array.isArray(body) ? body : body?.items ?? []).find((f) => String(f.id) === String(id)) : null;
    },
    [api],
  );

  // O endereço tem um pedido que não está carregado (recarregar a página ou "Avançar"): vai buscá-lo à API.
  // Se já não existir (ou o perfil não o puder ver), volta à lista.
  useEffect(() => {
    if (route.feature == null || detailId === route.feature) return undefined;
    let cancelled = false;
    findFeature(route.feature)
      .then((feature) => {
        if (cancelled) return;
        if (feature) setDetail(feature);
        else go({ page });
      })
      .catch(() => {}); // sem ligação: fica a carregar até mudar de ecrã
    return () => {
      cancelled = true;
    };
  }, [findFeature, route.feature, detailId, page, go]);

  // "Abrir pedido" numa notificação: abre o detalhe, onde se comenta e se responde.
  async function openFromNotification(notification) {
    try {
      const feature = await findFeature(notification.featureId);
      if (feature) {
        setDetail(feature);
        go({ page: 'backlog', feature: feature.id });
      }
    } catch {
      // sem ligação: fica nas notificações
    }
  }

  function screen() {
    if (profile) return <Profile api={api} id={profile} onBack={() => go({ page, feature: route.feature })} />; // voltar mostra o detalhe onde estava
    if (route.feature != null && !showDetail) return <Loading label="A carregar o pedido…" />;
    if (showDetail) {
      return (
        <FeatureComments
          api={api}
          feature={detail}
          backLabel={page === 'portal' ? 'Portal de pedidos' : 'Backlog'}
          onBack={() => go({ page })}
          canAdvance={user.role === 'SOFTWARE_DEVELOPER' || user.role === 'ADMIN'}
          canLink={user.role === 'SOFTWARE_DEVELOPER' || user.role === 'PRODUCT_OWNER' || user.role === 'ADMIN'}
          canEstimate={user.role === 'PRODUCT_OWNER' || user.role === 'ADMIN'}
          canEditFeature={(user.role === 'PRODUCT_OWNER' || user.role === 'ADMIN') && detail.status !== 'CONCLUIDA'}
          onChange={setDetail}
          onOpenProfile={(id) => go({ page, feature: route.feature, profile: id })}
        />
      );
    }
    if (page === 'admin' && user.role === 'ADMIN') return <Admin api={api} user={user} />;
    if (page === 'dashboard') return <Dashboard api={api} />;
    if (page === 'sprint') return <SprintBacklog api={api} />;
    if (page === 'roadmap') return <Roadmap api={api} />;
    if (page === 'me') return <MyProfile api={api} />;
    if (page === 'submit' && user.role === 'ADMIN') return <SubmitFeatureForm api={api} onViewMine={() => navigate('mine')} />;
    if (page === 'mine' && user.role === 'ADMIN') return <MyRequests api={api} onNew={() => navigate('submit')} />;
    if (page === 'notifications') return <Notifications api={api} onChange={onNotificationsChange} onOpen={openFromNotification} />;
    if (page === 'milestones') return <Milestones api={api} />;
    if (page === 'portal') return <FeatureList api={api} title="Portal de pedidos" canVote={user.role === 'ADMIN'} query={query} onQuery={setQuery} />;
    return ['PRODUCT_OWNER', 'SCRUM_MASTER', 'ADMIN'].includes(user.role) ? (
      <ProductBacklog api={api} query={query} onQuery={setQuery} onOpen={openDetail} canPrioritize={user.role !== 'SCRUM_MASTER'} />
    ) : (
      <DeveloperFeatures api={api} user={user} query={query} onQuery={setQuery} onOpen={openDetail} />
    );
  }

  return (
    <div className="shell">
      <Sidebar user={user} page={route.feature != null ? 'backlog' : page} onNavigate={navigate} query={query} onQuery={setQuery} searchRef={searchRef} onLogout={onLogout} unread={unread} />
      <main className="content">{screen()}</main>
    </div>
  );
}

// Só o que o ecrã precisa para escolher os menus; o email nunca vem para aqui (está em "O meu perfil", que se pede ao servidor).
const publicUser = ({ id, name, role }) => ({ id, name, role });

export default function App() {
  const [session, setSession] = useState(null); // só em memória: nada é guardado no browser
  const [booting, setBooting] = useState(true);
  const logout = useCallback(() => {
    setSession(null);
    clearHash();
    endSession().catch(() => {}); // sem ligação, o cookie expira sozinho
  }, []);
  const api = useMemo(() => makeApi(logout), [logout]);

  // Ao abrir, o servidor diz quem és (pelo cookie HttpOnly). Sem cookie válido, aparece o ecrã Entrar.
  useEffect(() => {
    let cancelled = false;
    clearLegacySession();
    makeApi()
      .me()
      .then(({ status, body }) => {
        if (!cancelled && status === 200 && body?.user?.id) setSession({ user: publicUser(body.user) });
      })
      .catch(() => {})
      .finally(() => !cancelled && setBooting(false));
    return () => {
      cancelled = true;
    };
  }, []);

  // Notificações por ler (a equipa): vê-se o total na sidebar. Atualiza ao abrir, ao voltar ao separador e depois de marcar como lida.
  const [unread, setUnread] = useState(0);
  const staff = Boolean(session); // todos os perfis têm notificações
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
        if (status !== 200 || !body?.user?.id) return;
        if (body.user.id !== session.user.id) setSession(null);
        else if (body.user.role !== session.user.role) {
          // o Administrador mudou o perfil desta conta: passa logo aos ecrãs do novo perfil
          setSession({ ...session, user: { ...session.user, role: body.user.role } });
        }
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

  if (booting) return <Loading label="A carregar…" />;
  if (!session) return <AuthScreens onSession={(next) => setSession({ user: publicUser(next.user) })} />;
  const Portal = session.user.role === 'CUSTOMER' ? CustomerPortal : StaffPortal;
  return <Portal key={session.user.id} api={api} user={session.user} onLogout={logout} unread={unread} onNotificationsChange={refreshUnread} />;
}
