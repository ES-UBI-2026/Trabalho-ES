import { useState } from 'react';
import AttachmentLink from './AttachmentLink.jsx';
import SubmitFeatureForm from './SubmitFeatureForm.jsx';
import { STATUS_LABEL } from './labels.js';
import { timeAgo } from './time.js';
import { useFeatures, useList } from './useFeatures.js';
import Loading from './Loading.jsx';

const votesText = (n) => `${n} ${n === 1 ? 'voto' : 'votos'}`;

// M11: os pedidos do próprio utilizador, com o estado, o motivo da rejeição, a release prevista e edição em EM_ANALISE (I-04).
export default function MyRequests({ api, onNew, now = new Date() }) {
  const { items, setItems, error, reload } = useFeatures(api);
  const milestones = useList(api.listMilestones); // só para dizer "previsto para a Release 1.2"; se falhar, fica sem essa parte
  const [editing, setEditing] = useState(null);

  if (error) {
    return (
      <div className="state" role="alert">
        <p>Não foi possível carregar os seus pedidos.</p>
        <button type="button" onClick={reload}>
          Tentar novamente
        </button>
      </div>
    );
  }
  if (items === null) return <Loading label="A carregar os seus pedidos…" />;

  const releaseTitle = new Map((milestones.items ?? []).map((m) => [m.id, m.title]));
  const mine = items.filter((f) => f.mine).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  function detail(f) {
    if (f.status === 'REJEITADO' && f.decisionNote) return f.decisionNote;
    const release = f.milestoneId && releaseTitle.get(f.milestoneId);
    return [timeAgo(f.createdAt, now), votesText(f.votes), release && `previsto para a ${release}`].filter(Boolean).join(' · ');
  }

  return (
    <section>
      <h2>Os meus pedidos</h2>
      {editing && (
        <SubmitFeatureForm
          key={editing.id}
          api={api}
          feature={editing}
          onCancel={() => setEditing(null)}
          onSaved={(updated) => {
            setItems((list) => list.map((x) => (x.id === updated.id ? { ...x, ...updated } : x)));
            setEditing(null);
          }}
        />
      )}
      {mine.length === 0 ? (
        <div className="state">
          <p>Ainda não submeteu pedidos.</p>
        </div>
      ) : (
        <ul className="rows">
          {mine.map((f) => (
            <li key={f.id}>
              <div className="body">
                <strong>{f.title}</strong>
                <p className="muted">{detail(f)}</p>
                <AttachmentLink feature={f} />
              </div>
              <div className="actions">
                {f.status === 'EM_ANALISE' && (
                  <button type="button" className="small" aria-label={`Editar ${f.title}`} onClick={() => setEditing(f)}>
                    Editar
                  </button>
                )}
                <span className={`status status-${f.status}`}>{STATUS_LABEL[f.status] ?? f.status}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p style={{ marginTop: 16 }}>
        <button type="button" className="link" onClick={onNew}>
          Novo pedido
        </button>
      </p>
    </section>
  );
}
