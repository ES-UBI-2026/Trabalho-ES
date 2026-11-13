import { useState } from 'react';
import { STATUS_LABEL } from './labels.js';
import { useFeatures } from './useFeatures.js';

const SORTS = {
  top: { label: 'Mais votados', compare: (a, b) => b.votes - a.votes || new Date(b.createdAt) - new Date(a.createdAt) },
  recent: { label: 'Recentes', compare: (a, b) => new Date(b.createdAt) - new Date(a.createdAt) },
};

// UC5 / US5: lista pública de pedidos, com botão para votar (ou retirar o voto).
export default function FeatureList({ api }) {
  const { items, setItems, error, reload } = useFeatures(api);
  const [voteError, setVoteError] = useState(false);
  const [sort, setSort] = useState('top');

  async function vote(id) {
    setVoteError(false);
    try {
      const { status, body } = await api.vote(id);
      if (status === 200) {
        setItems((list) => list.map((f) => (f.id === id ? { ...f, votes: body.votes, votedByMe: body.voted } : f)));
      } else {
        setVoteError(true);
      }
    } catch {
      setVoteError(true);
    }
  }

  if (error) {
    return (
      <div className="state" role="alert">
        <p>Não foi possível carregar os pedidos.</p>
        <button type="button" onClick={reload}>
          Tentar novamente
        </button>
      </div>
    );
  }
  if (items === null) return <p className="state">A carregar pedidos…</p>;
  if (items.length === 0) {
    return (
      <div className="state">
        <p>Ainda não há pedidos.</p>
        <p className="muted">Quando os clientes submeterem pedidos, aparecem aqui.</p>
      </div>
    );
  }

  return (
    <section>
      <h2>Ideias da comunidade</h2>
      <div className="row" role="group" aria-label="Ordenar por">
        {Object.entries(SORTS).map(([key, { label }]) => (
          <button key={key} type="button" className={sort === key ? 'pill pill-on' : 'pill'} aria-pressed={sort === key} onClick={() => setSort(key)}>
            {label}
          </button>
        ))}
      </div>

      {voteError && (
        <p className="error" role="alert">
          Não foi possível registar o voto. Tente novamente.
        </p>
      )}

      <ul className="cards">
        {[...items].sort(SORTS[sort].compare).map((f) => (
          <li key={f.id} className="card">
            <div className="card-body">
              <strong>{f.title}</strong>
              <p className="muted">{f.description}</p>
              <span className="badge">{STATUS_LABEL[f.status] ?? f.status}</span>
            </div>
            <button
              type="button"
              className={f.votedByMe ? 'vote vote-on' : 'vote'}
              aria-pressed={f.votedByMe}
              aria-label={`${f.votedByMe ? 'Retirar voto de' : 'Votar em'} ${f.title}`}
              disabled={f.status === 'REJEITADO'} // o servidor também recusa (409)
              onClick={() => vote(f.id)}
            >
              ▲ {f.votes}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
