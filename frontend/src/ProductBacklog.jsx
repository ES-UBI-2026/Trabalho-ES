import { useCallback, useEffect, useState } from 'react';
import { CATEGORY_LABEL, STATUS_LABEL } from './labels.js';

// Sem pontuação (tudo a 0) a lista fica pela data; depois de priorizar, pela pontuação.
const byPriority = (a, b) => b.priorityScore - a.priorityScore || new Date(b.createdAt) - new Date(a.createdAt);
const orDash = (value) => value ?? '—';

// UC2 / US1: backlog da Product Owner, com o botão "Sugerir prioridades (IA)".
export default function ProductBacklog({ api }) {
  const [items, setItems] = useState(null); // null = a carregar
  const [error, setError] = useState(false);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState(null); // { kind: 'ok' | 'info' | 'error', text }

  const load = useCallback(async () => {
    setItems(null);
    setError(false);
    try {
      const { status, body } = await api.listFeatures();
      if (status === 200) setItems(body);
      else setError(true);
    } catch {
      setError(true);
    }
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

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
        <button type="button" onClick={load}>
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
                <th>Categoria</th>
                <th>Votos</th>
                <th>Impacto</th>
                <th>Esforço</th>
                <th>Estado</th>
                <th>Prioridade</th>
              </tr>
            </thead>
            <tbody>
              {[...items].sort(byPriority).map((f, i) => (
                <tr key={f.id}>
                  <td>{i + 1}</td>
                  <td>{f.title}</td>
                  <td>{CATEGORY_LABEL[f.category] ?? f.category}</td>
                  <td>{f.votes}</td>
                  <td>{orDash(f.impact)}</td>
                  <td>{orDash(f.effort)}</td>
                  <td>
                    <span className="badge">{STATUS_LABEL[f.status] ?? f.status}</span>
                  </td>
                  <td>{f.priorityScore > 0 ? <span className="score">{f.priorityScore}/100</span> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
