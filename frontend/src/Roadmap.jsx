import { useCallback, useState } from 'react';
import { STATUS_LABEL } from './labels.js';
import RoadmapTimeline from './RoadmapTimeline.jsx';
import { useList } from './useFeatures.js';
import Loading from './Loading.jsx';

const COL_W = 230;
const NODE_W = 196;
const NODE_H = 54;
const ROW_H = 72;
const TOP = 34;
const short = (text) => (text.length > 24 ? `${text.slice(0, 23)}…` : text);

// Uma coluna por sprint (e "Sem sprint" à esquerda); em cada coluna, os pedidos por ordem.
function layout(roadmap) {
  const known = new Map(roadmap.sprints.map((s) => [s.id, s]));
  const columns = [{ id: null, name: 'Sem sprint' }, ...roadmap.sprints.map((s) => ({ id: s.id, name: s.name }))]
    .map((c) => ({ ...c, features: roadmap.features.filter((f) => (known.has(f.sprintId) ? f.sprintId : null) === c.id) }))
    .filter((c) => c.features.length > 0);
  const pos = new Map();
  columns.forEach((c, ci) => c.features.forEach((f, ri) => pos.set(f.id, { x: 10 + ci * COL_W, y: TOP + ri * ROW_H })));
  return { columns, pos, width: columns.length * COL_W + 10, height: TOP + Math.max(1, ...columns.map((c) => c.features.length)) * ROW_H };
}

// Seta do pedido de que se depende (esquerda ou acima) até ao pedido dependente.
function edgePath(from, to) {
  const y1 = from.y + NODE_H / 2;
  const y2 = to.y + NODE_H / 2;
  if (from.x === to.x) {
    const x = from.x + NODE_W;
    return `M ${x} ${y1} C ${x + 40} ${y1}, ${x + 40} ${y2}, ${x} ${y2}`;
  }
  return from.x < to.x
    ? `M ${from.x + NODE_W} ${y1} C ${from.x + NODE_W + 40} ${y1}, ${to.x - 40} ${y2}, ${to.x} ${y2}`
    : `M ${from.x} ${y1} C ${from.x - 40} ${y1}, ${to.x + NODE_W + 40} ${y2}, ${to.x + NODE_W} ${y2}`;
}

// UC4 / US4 (M4): Roadmap com as dependências, por datas (linha do tempo) ou por colunas de sprint. Uma seta liga o pedido de que se depende ao que depende dele;
// destacam-se os pedidos que impedem outros de começar. O filtro por sprint mostra só as tarefas desse sprint (CA2).
export default function Roadmap({ api }) {
  const [sprintId, setSprintId] = useState('');
  const [view, setView] = useState('timeline'); // 'timeline' (por datas) ou 'sprints' (colunas)
  const fetchRoadmap = useCallback(() => api.getRoadmap(sprintId || undefined), [api, sprintId]);
  const { items: roadmap, error, reload } = useList(fetchRoadmap);

  if (error) {
    return (
      <div className="state" role="alert">
        <p>Não foi possível carregar o Roadmap.</p>
        <button type="button" onClick={reload}>
          Tentar novamente
        </button>
      </div>
    );
  }
  if (roadmap === null) return <Loading label="A carregar o Roadmap…" />;

  const { columns, pos, width, height } = layout(roadmap);
  const title = new Map(roadmap.features.map((f) => [f.id, f.title]));
  return (
    <section>
      <div className="row between">
        <h2>Roadmap</h2>
        <select aria-label="Filtrar por sprint" value={sprintId} onChange={(e) => setSprintId(e.target.value)}>
          <option value="">Todos os sprints</option>
          {roadmap.sprints.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <div className="tabs" role="group" aria-label="Vista do Roadmap">
        <button type="button" aria-pressed={view === 'timeline'} onClick={() => setView('timeline')}>
          Linha do tempo
        </button>
        <button type="button" aria-pressed={view === 'sprints'} onClick={() => setView('sprints')}>
          Por sprint
        </button>
      </div>

      {roadmap.features.length === 0 ? (
        <div className="state">
          <p>Ainda não há pedidos no Roadmap.</p>
          <p className="muted">Aparecem aqui os pedidos aprovados, em desenvolvimento e concluídos.</p>
        </div>
      ) : (
        <>
          <p className="legend">
            <span className="swatch blocking" /> impede outros de começar <span className="swatch blocked" /> bloqueado por outro pedido
            {view === 'timeline' && (
              <>
                {' '}
                <span className="swatch today" /> hoje <span className="swatch release" /> release
              </>
            )}
          </p>
          {view === 'timeline' && <RoadmapTimeline roadmap={roadmap} sprintId={sprintId} />}
          {view === 'sprints' && <div className="roadmap">
            <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Diagrama de dependências entre pedidos">
              <defs>
                <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
                </marker>
              </defs>
              {columns.map((c, i) => (
                <text key={c.id ?? 'none'} x={10 + i * COL_W} y={18} className="col-title">
                  {c.name}
                </text>
              ))}
              {roadmap.dependencies.map((d) => (
                <path key={`${d.featureId}-${d.dependsOnId}`} className="edge" d={edgePath(pos.get(d.dependsOnId), pos.get(d.featureId))} markerEnd="url(#arrow)" />
              ))}
              {roadmap.features.map((f) => (
                <g key={f.id} className={`node${f.blocking ? ' blocking' : ''}${f.blocked ? ' blocked' : ''}`} transform={`translate(${pos.get(f.id).x} ${pos.get(f.id).y})`}>
                  <title>{`${f.title} · ${STATUS_LABEL[f.status] ?? f.status}`}</title>
                  <rect width={NODE_W} height={NODE_H} rx={6} />
                  <text x={10} y={22}>
                    {short(f.title)}
                  </text>
                  <text x={10} y={42} className="sub">
                    {STATUS_LABEL[f.status] ?? f.status}
                  </text>
                </g>
              ))}
            </svg>
          </div>}

          <h3>Dependências</h3>
          {roadmap.dependencies.length === 0 ? (
            <p className="muted">Nenhum pedido depende de outro. Ligue-os no detalhe do pedido, em "Depende de".</p>
          ) : (
            <ul className="deps-list">
              {roadmap.dependencies.map((d) => (
                <li key={`${d.featureId}-${d.dependsOnId}`}>
                  <strong>{title.get(d.featureId)}</strong> depende de <strong>{title.get(d.dependsOnId)}</strong>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
