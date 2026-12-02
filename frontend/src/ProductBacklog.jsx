import { useState } from 'react';
import { CATEGORIES, CATEGORY_LABEL, STATUS_LABEL, TAGS, TAG_LABEL, effortLevel, impactLevel, matchesQuery } from './labels.js';
import { useFeatures } from './useFeatures.js';
import Loading from './Loading.jsx';

const PENDING = ['EM_ANALISE', 'APROVADO'];
// Sem pontuação (tudo a 0) a lista fica pela data; depois de aplicar a ordem, pela pontuação.
const byPriority = (a, b) => b.priorityScore - a.priorityScore || new Date(b.createdAt) - new Date(a.createdAt);
const NO_FILTERS = { status: '', category: '', tag: '' };

// US1 CA3: a PO fixa a prioridade (1 a 100) de um pedido pendente; a IA deixa de a recalcular.
function PriorityEditor({ feature, onSave }) {
  const saved = feature.manualPriority ? String(feature.priorityScore) : '';
  const [value, setValue] = useState(saved);
  return (
    <div className="actions">
      <input
        type="number"
        min={1}
        max={100}
        className="priority-input"
        aria-label={`Prioridade de ${feature.title}`}
        placeholder="1-100"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      {value !== '' && value !== saved && ( // o botão só aparece quando há um número novo para guardar
        <button type="button" className="small" aria-label={`Guardar a prioridade de ${feature.title}`} onClick={() => onSave(feature, Number(value))}>
          Fixar
        </button>
      )}
    </div>
  );
}

// UC2 / US1 (M1): backlog da Product Owner. "Sugerir ordem" mostra a sugestão da IA com as subidas e descidas;
// só se aplica (ou descarta) depois de a PO a ver.
// canPrioritize: só a Product Owner sugere a ordem e fixa prioridades; o Scrum Master também aprova e rejeita.
export default function ProductBacklog({ api, query = '', onQuery, onOpen, canPrioritize = true }) {
  const { items, setItems, error, reload } = useFeatures(api);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState(null); // { kind: 'ok' | 'info' | 'error', text }
  const [suggestion, setSuggestion] = useState(null); // pedidos pela ordem sugerida, ainda não aplicada
  const [filters, setFilters] = useState(NO_FILTERS);
  const [rejecting, setRejecting] = useState(null); // { id, reason }

  const setFilter = (field) => (e) => setFilters((f) => ({ ...f, [field]: e.target.value }));
  const clearFilters = () => {
    setFilters(NO_FILTERS);
    onQuery?.('');
  };

  // Aprovar ou rejeitar um pedido em análise; ao rejeitar, a PO pode dizer porquê (o cliente vê o motivo).
  async function decide(feature, decision, reason) {
    setNotice(null);
    const failure = { kind: 'error', text: 'Não foi possível guardar a decisão. Tente novamente.' };
    try {
      const { status, body } = await api.setStatus(feature.id, decision, reason);
      if (status === 200) {
        setItems((list) => list.map((f) => (f.id === feature.id ? { ...f, status: decision, decisionNote: body.decisionNote ?? null } : f)));
        setRejecting(null);
      } else {
        setNotice(status === 409 ? { kind: 'error', text: 'Este pedido já foi decidido. Recarregue a página.' } : failure);
      }
    } catch {
      setNotice(failure);
    }
  }

  async function setPriority(feature, priorityScore) {
    setNotice(null);
    const failure = { kind: 'error', text: 'Não foi possível guardar a prioridade. Tente novamente.' };
    try {
      const { status } = await api.setPriority(feature.id, priorityScore);
      if (status === 200) {
        setItems((list) => list.map((f) => (f.id === feature.id ? { ...f, priorityScore, manualPriority: true } : f)));
        setSuggestion(null);
        setNotice({ kind: 'ok', text: `Prioridade de “${feature.title}” fixada em ${priorityScore}. A IA já não a recalcula.` });
      } else {
        setNotice(status === 400 ? { kind: 'error', text: 'A prioridade tem de ser um número inteiro de 1 a 100.' } : status === 409 ? { kind: 'error', text: 'Só se prioriza pedidos em análise ou aprovados.' } : failure);
      }
    } catch {
      setNotice(failure);
    }
  }

  async function run(apply) {
    setRunning(true);
    setNotice(null);
    const failure = { kind: 'error', text: 'Não foi possível priorizar o backlog. Tente novamente.' };
    try {
      const { status, body } = await api.prioritizeBacklog({ apply });
      if (status !== 200) {
        setNotice(failure);
      } else if (body.features.length === 0) {
        setNotice({ kind: 'info', text: body.message }); // US1 CA2: "Sem dados suficientes para análise"
      } else if (apply) {
        const ranked = new Map(body.features.map((f) => [f.id, f]));
        setItems((list) => list.map((f) => (ranked.has(f.id) ? { ...f, ...ranked.get(f.id) } : f)));
        setSuggestion(null);
        setNotice({ kind: 'ok', text: `Ordem aplicada: ${body.features.length} pedidos, por impacto, votos e esforço.` }); // US1 CA1
      } else {
        setSuggestion(body.features);
      }
    } catch {
      setNotice(failure);
    } finally {
      setRunning(false);
    }
  }

  if (error) {
    return (
      <div className="state" role="alert">
        <p>Não foi possível carregar o backlog.</p>
        <p className="muted">Verifique a ligação e tente novamente.</p>
        <button type="button" onClick={reload}>
          Tentar novamente
        </button>
      </div>
    );
  }
  if (items === null) return <Loading label="A carregar backlog…" />;

  const current = [...items].sort(byPriority);
  const currentRank = new Map(current.filter((f) => PENDING.includes(f.status)).map((f, i) => [f.id, i]));
  const byId = new Map(items.map((f) => [f.id, f]));
  // Com uma sugestão ativa, os pedidos pendentes aparecem pela ordem sugerida e os restantes depois.
  const rows = suggestion
    ? [
        ...suggestion.map((s) => ({ ...byId.get(s.id), impact: s.impact, effort: s.effort, priorityScore: s.priorityScore })),
        ...current.filter((f) => !suggestion.some((s) => s.id === f.id)),
      ]
    : current;
  const suggestedIds = new Set((suggestion ?? []).map((s) => s.id));
  const delta = (f, index) => (suggestedIds.has(f.id) ? currentRank.get(f.id) - index : 0);

  const visible = rows
    .map((f, i) => ({ f, rank: i + 1, move: delta(f, i) }))
    .filter(
      ({ f }) =>
        matchesQuery(f, query) &&
        (!filters.status || f.status === filters.status) &&
        (!filters.category || f.category === filters.category) &&
        (!filters.tag || f.tags?.includes(filters.tag)),
    );
  const filtered = Boolean(query.trim() || filters.status || filters.category || filters.tag);

  return (
    <section>
      <div className="row between">
        <h2>Backlog</h2>
        {canPrioritize && (
          <button type="button" className="primary" disabled={running} aria-busy={running} onClick={() => run(false)}>
            {running ? 'A analisar…' : 'Sugerir ordem'}
          </button>
        )}
      </div>

      <div className="filters">
        <input type="search" aria-label="Pesquisar no backlog" placeholder="Pesquisar" value={query} onChange={(e) => onQuery?.(e.target.value)} />
        <select aria-label="Filtrar por estado" value={filters.status} onChange={setFilter('status')}>
          <option value="">Estado</option>
          {Object.entries(STATUS_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select aria-label="Filtrar por categoria" value={filters.category} onChange={setFilter('category')}>
          <option value="">Categoria</option>
          {CATEGORIES.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select aria-label="Filtrar por tag" value={filters.tag} onChange={setFilter('tag')}>
          <option value="">Tag</option>
          {TAGS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {notice && (
        <p className={`notice ${notice.kind === 'ok' ? 'ok' : notice.kind === 'error' ? 'bad' : ''}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
          {notice.text}
        </p>
      )}
      {suggestion && (
        <div className="notice row between" role="status">
          <span>Ordem sugerida por impacto, esforço e votos. Ainda não foi aplicada.</span>
          <span className="row">
            <button type="button" className="small" disabled={running} onClick={() => setSuggestion(null)}>
              Descartar
            </button>
            <button type="button" className="small primary" disabled={running} onClick={() => run(true)}>
              Aplicar
            </button>
          </span>
        </div>
      )}

      {items.length === 0 ? (
        <div className="state">
          <p>Ainda não há pedidos</p>
          <p className="muted">Os pedidos dos clientes aparecem aqui.</p>
        </div>
      ) : visible.length === 0 ? (
        <div className="state">
          <p>{query.trim() ? `Nada encontrado para “${query.trim()}”` : 'Nenhum pedido com estes filtros.'}</p>
          <p className="muted">Tente outros termos ou remova os filtros.</p>
          <button type="button" onClick={clearFilters}>
            Limpar filtros
          </button>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <caption className="sr-only">Pedidos de funcionalidades por ordem de prioridade</caption>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Funcionalidade</th>
                  <th className="num">Votos</th>
                  <th className="col-extra">Impacto</th>
                  <th className="col-extra">Esforço</th>
                  <th>Estado</th>
                  {canPrioritize && <th>Prioridade</th>}
                  <th>Decisão</th>
                </tr>
              </thead>
              <tbody>
                {visible.map(({ f, rank, move }) => (
                  <tr key={f.id}>
                    <td className="rank">
                      {rank}
                      {f.manualPriority && (
                        <span className="muted" title="Prioridade fixada pela Product Owner">
                          {' '}
                          manual
                        </span>
                      )}
                      {move !== 0 && (
                        <span className={`delta ${move > 0 ? 'up' : 'down'}`} aria-label={move > 0 ? `sobe ${move}` : `desce ${-move}`}>
                          {move > 0 ? `↑${move}` : `↓${-move}`}
                        </span>
                      )}
                    </td>
                    <td className="title">
                      <button type="button" aria-label={`Abrir ${f.title}`} onClick={() => onOpen?.(f)}>
                        {f.title}
                      </button>
                      <span className="muted">{[CATEGORY_LABEL[f.category] ?? f.category, ...(f.tags ?? []).map((t) => TAG_LABEL[t] ?? t)].join(' · ')}</span>
                    </td>
                    <td className="num">{f.votes}</td>
                    <td className="col-extra">{impactLevel(f.impact)}</td>
                    <td className="col-extra">{effortLevel(f.effort)}</td>
                    <td>
                      <span className={`status status-${f.status}`}>{STATUS_LABEL[f.status] ?? f.status}</span>
                    </td>
                    {canPrioritize && <td>{PENDING.includes(f.status) && <PriorityEditor key={`${f.id}-${f.priorityScore}`} feature={f} onSave={setPriority} />}</td>}
                    <td>
                      {f.status === 'EM_ANALISE' && rejecting?.id === f.id ? (
                        <div className="reason">
                          <input
                            aria-label={`Motivo da rejeição de ${f.title}`}
                            placeholder="Motivo (opcional)"
                            maxLength={200}
                            value={rejecting.reason}
                            onChange={(e) => setRejecting({ id: f.id, reason: e.target.value })}
                          />
                          <button type="button" className="small primary" onClick={() => decide(f, 'REJEITADO', rejecting.reason)}>
                            Confirmar rejeição
                          </button>
                          <button type="button" className="small" onClick={() => setRejecting(null)}>
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        f.status === 'EM_ANALISE' && (
                          <div className="actions">
                            <button type="button" className="small" aria-label={`Aprovar ${f.title}`} onClick={() => decide(f, 'APROVADO')}>
                              Aprovar
                            </button>
                            <button type="button" className="small" aria-label={`Rejeitar ${f.title}`} onClick={() => setRejecting({ id: f.id, reason: '' })}>
                              Rejeitar
                            </button>
                          </div>
                        )
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="table-foot">
            {visible.length} {visible.length === 1 ? 'pedido' : 'pedidos'}
            {filtered && items.length !== visible.length ? ` de ${items.length}` : ''}
          </p>
        </>
      )}
    </section>
  );
}
