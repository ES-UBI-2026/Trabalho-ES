import { STATUS_LABEL } from './labels.js';
import { buildTimeline, HEAD_H, LABEL_W, ROW_H } from './timeline.js';

const BAR_H = 20;
const short = (text, n = 30) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);

// Seta do fim do pedido de que se depende até ao início do pedido que depende dele.
function link(from, to) {
  const x1 = from.x + from.w;
  const y1 = from.y + ROW_H / 2;
  const y2 = to.y + ROW_H / 2;
  return `M ${x1} ${y1} C ${x1 + 28} ${y1}, ${to.x - 28} ${y2}, ${to.x} ${y2}`;
}

// Roadmap por datas (M4): eixo de tempo com meses e semanas, os sprints como faixas, as milestones nas datas de release
// e uma barra por pedido. As setas mostram as dependências e a linha tracejada é hoje.
export default function RoadmapTimeline({ roadmap, sprintId, now = Date.now() }) {
  const tl = buildTimeline({ ...roadmap, filtered: Boolean(sprintId) }, now);
  const rowOf = new Map(tl.rows.map((r) => [r.feature.id, r]));

  return (
    <>
      {tl.rows.length > 0 && (
        <div className="roadmap timeline">
          <svg width={tl.width} height={tl.height} viewBox={`0 0 ${tl.width} ${tl.height}`} role="img" aria-label="Linha do tempo dos pedidos, por datas">
            <defs>
              <marker id="tl-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
              </marker>
            </defs>

            {tl.rows.map((r, i) => (
              <rect key={`stripe-${r.feature.id}`} x={0} y={r.y} width={tl.width} height={ROW_H} className={i % 2 ? 'tl-stripe' : 'tl-stripe alt'} />
            ))}
            {tl.weeks.map((w) => (
              <g key={`w-${w.x}`}>
                <line x1={w.x} x2={w.x} y1={28} y2={tl.height} className="tl-grid" />
                <text x={w.x + 3} y={42} className="tl-week">
                  {w.label}
                </text>
              </g>
            ))}
            {tl.months.map((m) => (
              <g key={`m-${m.x}`}>
                <line x1={m.x} x2={m.x} y1={0} y2={tl.height} className="tl-month-line" />
                <text x={m.x + 4} y={16} className="tl-month">
                  {m.label}
                </text>
              </g>
            ))}

            {tl.sprints.map((s) => (
              <g key={s.id}>
                <rect x={s.x} y={50} width={s.w} height={22} rx={4} className="tl-sprint" />
                <text x={s.x + 8} y={65} className="tl-sprint-name">
                  {short(s.name, Math.max(4, Math.floor(s.w / 7)))}
                </text>
              </g>
            ))}
            {tl.milestones.map((m) => (
              <g key={m.id} transform={`translate(${m.x} 88)`} className="tl-milestone">
                <title>{`${m.title} · ${m.date}`}</title>
                <path d="M 0 -7 L 7 0 L 0 7 L -7 0 z" />
                <text x={11} y={4}>
                  {short(m.title, 22)}
                </text>
              </g>
            ))}

            {tl.today !== null && <line x1={tl.today} x2={tl.today} y1={28} y2={tl.height} className="tl-today" />}

            {roadmap.dependencies.map((d) => {
              const from = rowOf.get(d.dependsOnId);
              const to = rowOf.get(d.featureId);
              return from && to ? <path key={`${d.featureId}-${d.dependsOnId}`} className="edge" d={link(from, to)} markerEnd="url(#tl-arrow)" /> : null;
            })}

            {tl.rows.map((r) => {
              const f = r.feature;
              return (
                <g key={f.id} className={`tl-row status-${f.status}${f.blocking ? ' blocking' : ''}${f.blocked ? ' blocked' : ''}`}>
                  <title>{`${f.title} · ${STATUS_LABEL[f.status] ?? f.status}`}</title>
                  <text x={10} y={r.y + ROW_H / 2 + 4} className="tl-label">
                    {short(f.title)}
                  </text>
                  <rect x={r.x} y={r.y + (ROW_H - BAR_H) / 2} width={r.w} height={BAR_H} rx={5} className="tl-bar" />
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {tl.outOfRange > 0 && (
        <p className="muted">
          {tl.outOfRange === 1 ? '1 milestone tem a data muito longe de hoje e não aparece' : `${tl.outOfRange} milestones têm a data muito longe de hoje e não aparecem`} na linha do tempo.
        </p>
      )}

      {tl.undated.length > 0 && (
        <>
          <h3>Sem datas</h3>
          <p className="muted">Ainda não estão num sprint nem começaram, por isso não têm barra na linha do tempo.</p>
          <ul className="deps-list">
            {tl.undated.map((f) => (
              <li key={f.id}>
                <strong>{f.title}</strong> <span className={`status status-${f.status}`}>{STATUS_LABEL[f.status] ?? f.status}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
