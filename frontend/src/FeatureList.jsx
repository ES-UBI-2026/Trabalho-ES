import { useState } from 'react';
import { STATUS_LABEL, matchesQuery } from './labels.js';
import { useFeatures } from './useFeatures.js';
import Loading from './Loading.jsx';

const byVotes = (a, b) => b.votes - a.votes || new Date(b.createdAt) - new Date(a.createdAt);
const byDate = (a, b) => new Date(b.createdAt) - new Date(a.createdAt);
const TABS = [
  { id: 'top', label: 'Mais votados', filter: () => true, compare: byVotes },
  { id: 'recent', label: 'Recentes', filter: () => true, compare: byDate },
  { id: 'approved', label: 'Aprovados', filter: (f) => f.status === 'APROVADO', compare: byVotes },
];

// UC5 / US5 (M5): lista pública de pedidos, com botão para votar (ou retirar o voto).
// Os pedidos rejeitados não aparecem: já não vão ser desenvolvidos e não aceitam votos. canVote false: só o Customer (e o Administrador) votam.
export default function FeatureList({ api, title = 'Pedidos', canVote = true, searchBox = false, query = '', onQuery }) {
  const { items, setItems, error, reload } = useFeatures(api);
  const [voteError, setVoteError] = useState(false);
  const [tab, setTab] = useState('top');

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
  if (items === null) return <Loading label="A carregar pedidos…" />;

  const current = TABS.find((t) => t.id === tab);
  const open = items.filter((f) => f.status !== 'REJEITADO');
  const visible = open.filter((f) => current.filter(f) && matchesQuery(f, query)).sort(current.compare);

  return (
    <section>
      <h2>{title}</h2>
      {searchBox && <input type="search" aria-label="Pesquisar pedidos" placeholder="Pesquisar" value={query} onChange={(e) => onQuery(e.target.value)} />}
      <div className="tabs" role="group" aria-label="Ordenar por">
        {TABS.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {voteError && (
        <p className="error" role="alert">
          Não foi possível registar o voto. Tente novamente.
        </p>
      )}

      {open.length === 0 ? (
        <div className="state">
          <p>Ainda não há pedidos.</p>
          <p className="muted">Quando os clientes submeterem pedidos, aparecem aqui.</p>
        </div>
      ) : visible.length === 0 ? (
        <div className="state">
          <p>{query.trim() ? `Nada encontrado para “${query.trim()}”` : 'Ainda não há pedidos aprovados.'}</p>
          {query.trim() && (
            <>
              <p className="muted">Tente outros termos ou remova os filtros.</p>
              <button type="button" onClick={() => onQuery('')}>
                Limpar filtros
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
              <button
                type="button"
                className={f.votedByMe ? 'vote on' : 'vote'}
                aria-pressed={f.votedByMe}
                aria-label={`${f.votedByMe ? 'Retirar voto de' : 'Votar em'} ${f.title}`}
                disabled={!canVote || f.mine}
                title={f.mine ? 'Não pode votar no seu próprio pedido' : undefined}
                onClick={() => vote(f.id)}
              >
                <span aria-hidden="true">▲</span>
                {f.votes}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
