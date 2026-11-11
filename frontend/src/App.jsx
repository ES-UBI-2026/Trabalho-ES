import { useEffect, useMemo, useState } from 'react';
import { fetchDevToken, makeApi } from './api.js';
import FeatureList from './FeatureList.jsx';
import ProductBacklog from './ProductBacklog.jsx';
import SubmitFeatureForm from './SubmitFeatureForm.jsx';

// shortcut: utilizadores de desenvolvimento (dois clientes e uma PO) para ver os perfis e o voto por utilizador; trocar pelo login real.
const DEV_USERS = [
  { id: 'helena', label: 'Helena (Customer)', role: 'CUSTOMER' },
  { id: 'rui', label: 'Rui (Customer)', role: 'CUSTOMER' },
  { id: 'sofia', label: 'Sofia (Product Owner)', role: 'PRODUCT_OWNER' },
];

export default function App() {
  const [userId, setUserId] = useState(DEV_USERS[0].id);
  const [token, setToken] = useState(null);
  const [connectError, setConnectError] = useState(false);
  const [tab, setTab] = useState('list');
  const user = DEV_USERS.find((u) => u.id === userId);
  const isOwner = user.role === 'PRODUCT_OWNER';

  useEffect(() => {
    let cancelled = false;
    setToken(null);
    setConnectError(false);
    setTab('list');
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

  return (
    <div className={isOwner ? 'app app-wide' : 'app'}>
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
        {api && isOwner && <ProductBacklog api={api} />}
        {api && !isOwner && (tab === 'list' ? <FeatureList api={api} /> : <SubmitFeatureForm api={api} onViewList={() => setTab('list')} />)}
      </main>

      {!isOwner && (
        <nav aria-label="Secções">
          <button type="button" aria-current={tab === 'list'} onClick={() => setTab('list')}>
            Pedidos
          </button>
          <button type="button" aria-current={tab === 'submit'} onClick={() => setTab('submit')}>
            Submeter
          </button>
        </nav>
      )}
    </div>
  );
}
