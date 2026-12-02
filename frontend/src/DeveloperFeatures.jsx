import { STATUS_LABEL, matchesQuery } from './labels.js';
import { useFeatures } from './useFeatures.js';
import Loading from './Loading.jsx';

// Backlog do developer e do Scrum Master: veem os pedidos e abrem o detalhe, onde comentam (UC7 / US7).
export default function DeveloperFeatures({ api, query = '', onQuery, onOpen }) {
  const { items, error, reload } = useFeatures(api);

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

  const visible = items.filter((f) => matchesQuery(f, query));
  return (
    <section>
      <h2>Backlog</h2>
      {items.length === 0 ? (
        <div className="state">
          <p>Ainda não há pedidos.</p>
        </div>
      ) : visible.length === 0 ? (
        <div className="state">
          <p>Nada encontrado para “{query.trim()}”</p>
          <p className="muted">Tente outros termos ou remova os filtros.</p>
          <button type="button" onClick={() => onQuery('')}>
            Limpar filtros
          </button>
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
