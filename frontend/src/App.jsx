import { useEffect, useMemo, useState } from 'react';
import { fetchDevToken, makeApi } from './api.js';
import FeatureList from './FeatureList.jsx';
import SubmitFeatureForm from './SubmitFeatureForm.jsx';

// shortcut: dois clientes de desenvolvimento para ver o voto por utilizador; trocar pelo login real.
const DEV_USERS = [
  { id: 'helena', label: 'Helena (Customer)' },
  { id: 'rui', label: 'Rui (Customer)' },
];

export default function App() {
  const [user, setUser] = useState(DEV_USERS[0].id);
  const [token, setToken] = useState(null);
  const [connectError, setConnectError] = useState(false);
  const [tab, setTab] = useState('list');

  useEffect(() => {
    let cancelled = false;
    setToken(null);
    setConnectError(false);
    fetchDevToken('CUSTOMER', user)
      .then(({ status, body }) => {
        if (cancelled) return;
        if (status === 200) setToken(body.token);
        else setConnectError(true);
      })
      .catch(() => !cancelled && setConnectError(true));
    return () => {
      cancelled = true;
    };
  }, [user]);

  const api = useMemo(() => (token ? makeApi(token) : null), [token]);

  return (
    <div className="app">
      <header>
        <h1>RoadFlow</h1>
        <label className="dev-user">
          <span className="sr-only">Utilizador de desenvolvimento</span>
          <select value={user} onChange={(e) => setUser(e.target.value)}>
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
        {api && (tab === 'list' ? <FeatureList api={api} /> : <SubmitFeatureForm api={api} onViewList={() => setTab('list')} />)}
      </main>

      <nav aria-label="Secções">
        <button type="button" aria-current={tab === 'list'} onClick={() => setTab('list')}>
          Pedidos
        </button>
        <button type="button" aria-current={tab === 'submit'} onClick={() => setTab('submit')}>
          Submeter
        </button>
      </nav>
    </div>
  );
}
