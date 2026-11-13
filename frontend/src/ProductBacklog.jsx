import { useState } from 'react';
import { CATEGORY_LABEL, STATUS_LABEL } from './labels.js';
import { useFeatures } from './useFeatures.js';

// Sem pontuação (tudo a 0) a lista fica pela data; depois de priorizar, pela pontuação.
const byPriority = (a, b) => b.priorityScore - a.priorityScore || new Date(b.createdAt) - new Date(a.createdAt);
const orDash = (value) => value ?? '—';

// UC2 / US1: backlog da Product Owner, com o botão "Sugerir prioridades (IA)".
export default function ProductBacklog({ api, onOpenComments }) {
  const { items, setItems, error, reload } = useFeatures(api);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState(null); // { kind: 'ok' | 'info' | 'error', text }

  // Aprovar ou rejeitar um pedido em análise.
  async function decide(feature, decision) {
    setNotice(null);
    const failure = { kind: 'error', text: 'Não foi possível guardar a decisão. Tente novamente.' };
    try {
      const { status } = await api.setStatus(feature.id, decision);
      if (status === 200) {
        setItems((list) => list.map((f) => (f.id === feature.id ? { ...f, status: decision } : f)));
      } else {
        setNotice(status === 409 ? { kind: 'error', text: 'Este pedido já foi decidido. Recarregue a página.' } : failure);
      }
    } catch {
      setNotice(failure);
    }
  }

  async function prioritize() {
    setRunning(true);
    setNotice(null);
    try {
      const { status, body } = await api.prioritizeBacklog();
      if (status !== 200) {
        setNotice({ kind: 'error', text: 'Não foi possível priorizar o backlog. Tente novamente.' });
      } else if (body.features.length === 0) {
        setNotice({ kind: 'info', text: body.message }); // US1 CA2: "Sem dados suficientes para análise"
      } else {
        const ranked = new Map(body.features.map((f) => [f.id, f]));
        setItems((list) => list.map((f) => (ranked.has(f.id) ? { ...f, ...ranked.get(f.id) } : f)));
        setNotice({ kind: 'ok', text: `Backlog reordenado pela IA: ${body.features.length} pedidos, por impacto, votos e esforço.` }); // US1 CA1
      }
    } catch {
      setNotice({ kind: 'error', text: 'Não foi possível priorizar o backlog. Tente novamente.' });
    } finally {
      setRunning(false);
    }
  }

  if (error) {
    return (
      <div className="state" role="alert">
        <p>Não foi possível carregar o backlog.</p>
        <button type="button" onClick={reload}>
          Tentar novamente
        </button>
      </div>
    );
  }
  if (items === null) return <p className="state">A carregar backlog…</p>;

  return (
    <section>
      <div className="header-row">
        <h2>Product Backlog</h2>
        <button type="button" className="primary ai-button" disabled={running} aria-busy={running} onClick={prioritize}>
          {running ? 'A analisar…' : '✨ Sugerir prioridades (IA)'}
        </button>
      </div>

      {notice && (
        <p className={`notice notice-${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
          {notice.text}
        </p>
      )}

      {items.length === 0 ? (
        <div className="state">
          <p>Ainda não há pedidos.</p>
          <p className="muted">Quando os clientes submeterem pedidos, aparecem aqui.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <caption className="sr-only">Pedidos de funcionalidades por ordem de prioridade</caption>
            <thead>
              <tr>
                <th>#</th>
                <th>Funcionalidade</th>
                <th className="col-extra">Categoria</th>
                <th>Votos</th>
                <th className="col-extra">Impacto</th>
                <th className="col-extra">Esforço</th>
                <th>Estado</th>
                <th>Prioridade</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {[...items].sort(byPriority).map((f, i) => (
                <tr key={f.id}>
                  <td>{i + 1}</td>
                  <td className="title">{f.title}</td>
                  <td className="col-extra">{CATEGORY_LABEL[f.category] ?? f.category}</td>
                  <td>{f.votes}</td>
                  <td className="col-extra">{orDash(f.impact)}</td>
                  <td className="col-extra">{orDash(f.effort)}</td>
                  <td>
                    <span className="badge">{STATUS_LABEL[f.status] ?? f.status}</span>
                  </td>
                  <td>{f.priorityScore > 0 ? <span className="score">{f.priorityScore}/100</span> : '—'}</td>
                  <td>
                    <div className="row-actions">
                      {f.status === 'EM_ANALISE' && (
                        <>
                          <button type="button" aria-label={`Aprovar ${f.title}`} onClick={() => decide(f, 'APROVADO')}>
                            Aprovar
                          </button>
                          <button type="button" className="secondary" aria-label={`Rejeitar ${f.title}`} onClick={() => decide(f, 'REJEITADO')}>
                            Rejeitar
                          </button>
                        </>
                      )}
                      {onOpenComments && (
                        <button type="button" className="secondary" aria-label={`Comentários de ${f.title}`} onClick={() => onOpenComments(f)}>
                          Comentários
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
