import { STATUS_LABEL } from './labels.js';
import { useFeatures } from './useFeatures.js';

// O developer vê as funcionalidades e abre os comentários de cada uma (UC7 / US7).
export default function DeveloperFeatures({ api, onOpenComments }) {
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
  if (items === null) return <p className="state">A carregar funcionalidades…</p>;
  if (items.length === 0) return <p className="state">Ainda não há funcionalidades.</p>;

  return (
    <section>
      <h2>Funcionalidades</h2>
      <ul className="cards">
        {items.map((f) => (
          <li key={f.id} className="card">
            <div className="card-body">
              <strong>{f.title}</strong>
              <p className="muted">{f.description}</p>
              <span className="badge">{STATUS_LABEL[f.status] ?? f.status}</span>
            </div>
            <button type="button" aria-label={`Comentários de ${f.title}`} onClick={() => onOpenComments(f)}>
              Comentários
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
