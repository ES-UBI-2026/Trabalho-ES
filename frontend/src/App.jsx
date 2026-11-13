import { useEffect, useMemo, useState } from 'react';
import { fetchDevToken, makeApi } from './api.js';
import DeveloperFeatures from './DeveloperFeatures.jsx';
import FeatureComments from './FeatureComments.jsx';
import FeatureList from './FeatureList.jsx';
import Milestones from './Milestones.jsx';
import ProductBacklog from './ProductBacklog.jsx';
import SubmitFeatureForm from './SubmitFeatureForm.jsx';

// shortcut: utilizadores de desenvolvimento, um por perfil (e dois clientes para ver o voto por utilizador); trocar pelo login real.
const DEV_USERS = [
  { id: 'helena', label: 'Helena (Customer)', role: 'CUSTOMER' },
  { id: 'rui', label: 'Rui (Customer)', role: 'CUSTOMER' },
  { id: 'sofia', label: 'Sofia (Product Owner)', role: 'PRODUCT_OWNER' },
  { id: 'tiago', label: 'Tiago (Developer)', role: 'SOFTWARE_DEVELOPER' },
];

// Secções de cada perfil (a primeira abre por omissão).
const TABS = {
  CUSTOMER: [
    { id: 'list', label: 'Pedidos' },
    { id: 'submit', label: 'Submeter' },
  ],
  PRODUCT_OWNER: [
    { id: 'backlog', label: 'Backlog' },
    { id: 'milestones', label: 'Milestones' },
  ],
  SOFTWARE_DEVELOPER: [{ id: 'features', label: 'Funcionalidades' }],
};

export default function App() {
  const [userId, setUserId] = useState(DEV_USERS[0].id);
  const [token, setToken] = useState(null);
  const [connectError, setConnectError] = useState(false);
  const user = DEV_USERS.find((u) => u.id === userId);
  const tabs = TABS[user.role];
  const [tab, setTab] = useState(tabs[0].id);
  const [detail, setDetail] = useState(null); // pedido aberto nos comentários

  useEffect(() => {
    let cancelled = false;
    setToken(null);
    setConnectError(false);
    setTab(TABS[user.role][0].id);
    setDetail(null);
    fetchDevToken(user.role, user.id)
      .then(({ status, body }) => {
        if (cancelled) return;
        if (status === 200) setToken(body.token);
        else setConnectError(true);
      })
      .catch(() => !cancelled && setConnectError(true));
    return () => {
      cancelled = true;
    };
  }, [user.id, user.role]);

  const api = useMemo(() => (token ? makeApi(token) : null), [token]);

  const selectTab = (id) => {
    setTab(id);
    setDetail(null);
  };

  function screen() {
    if (detail) return <FeatureComments api={api} feature={detail} onBack={() => setDetail(null)} />;
    switch (tab) {
      case 'list':
        return <FeatureList api={api} />;
      case 'submit':
        return <SubmitFeatureForm api={api} onViewList={() => selectTab('list')} />;
      case 'backlog':
        return <ProductBacklog api={api} onOpenComments={setDetail} />;
      case 'milestones':
        return <Milestones api={api} />;
      case 'features':
        return <DeveloperFeatures api={api} onOpenComments={setDetail} />;
      default:
        return null;
    }
  }

  return (
    <div className={user.role === 'CUSTOMER' ? 'app' : 'app app-wide'}>
      <header>
        <h1>RoadFlow</h1>
        <label className="dev-user">
          <span className="sr-only">Utilizador de desenvolvimento</span>
          <select value={userId} onChange={(e) => setUserId(e.target.value)}>
            {DEV_USERS.map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>
        </label>
      </header>

      <main>
        {connectError && (
          <p className="error" role="alert">
            Não foi possível ligar à API. Confirme que o backend está a correr (<code>npm run dev</code> na pasta backend).
          </p>
        )}
        {!connectError && !api && <p className="state">A ligar…</p>}
        {api && screen()}
      </main>

      {tabs.length > 1 && (
        <nav aria-label="Secções">
          {tabs.map((t) => (
            <button key={t.id} type="button" aria-current={tab === t.id} onClick={() => selectTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
