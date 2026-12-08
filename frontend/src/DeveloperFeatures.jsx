import { useState } from 'react';
import { STATUS_LABEL, matchesQuery } from './labels.js';
import { useFeatures } from './useFeatures.js';
import Loading from './Loading.jsx';

// Backlog do developer: começa filtrado pelos seus pedidos ("Os meus", I-29 / C4) e deixa ver todos.
export default function DeveloperFeatures({ api, user = null, query = '', onQuery, onOpen }) {
  const { items, error, reload } = useFeatures(api);
  const [onlyMine, setOnlyMine] = useState(Boolean(user));

  if (error) {
    return (
      <div className="state" role="alert">
        <p>Não foi possível carregar as funcionalidades.</p>
        <button type="button" onClick={reload}>
          Tentar novamente
        </button>
      </div>
    );
  }
  if (items === null) return <Loading label="A carregar funcionalidades…" />;

  const scoped = onlyMine && user ? items.filter((f) => f.assigneeId === user.id) : items;
  const visible = scoped.filter((f) => matchesQuery(f, query));
  return (
    <section>
      <h2>Backlog</h2>
      {user && (
        <div className="tabs" role="group" aria-label="Filtrar pedidos">
          <button type="button" aria-pressed={onlyMine} onClick={() => setOnlyMine(true)}>
            Os meus
          </button>
          <button type="button" aria-pressed={!onlyMine} onClick={() => setOnlyMine(false)}>
            Todos
          </button>
        </div>
      )}
      {items.length === 0 ? (
        <div className="state">
          <p>Ainda não há pedidos.</p>
        </div>
      ) : visible.length === 0 ? (
        <div className="state">
          {query.trim() ? (
            <>
              <p>Nada encontrado para “{query.trim()}”</p>
              <p className="muted">Tente outros termos ou remova os filtros.</p>
              <button type="button" onClick={() => onQuery?.('')}>
                Limpar filtros
              </button>
            </>
          ) : (
            <>
              <p>Ainda não tem pedidos atribuídos.</p>
              <button type="button" onClick={() => setOnlyMine(false)}>
                Ver todos
              </button>
            </>
          )}
        </div>
      ) : (
        <ul className="rows">
          {visible.map((f) => (
            <li key={f.id}>
              <div className="body">
                <strong>{f.title}</strong>
                <p className="muted">{f.description}</p>
                <span className={`status status-${f.status}`}>{STATUS_LABEL[f.status] ?? f.status}</span>
              </div>
              <button type="button" aria-label={`Abrir ${f.title}`} onClick={() => onOpen(f)}>
                Abrir
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
