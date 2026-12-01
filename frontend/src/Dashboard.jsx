import { useCallback } from 'react';
import { useList } from './useFeatures.js';

// Horas até 2 dias; depois, dias com uma casa decimal (vírgula, como em português).
const comma = (n) => String(n).replace('.', ',');
const duration = (hours) => (hours == null ? '—' : hours < 48 ? `${comma(hours)} h` : `${comma(Math.round((hours / 24) * 10) / 10)} dias`);
// O Excel interpreta uma célula que começa por = + - @ como fórmula.
const safe = (text) => (/^[=+\-@]/.test(text) ? `'${text}` : text);

function exportCsv(features) {
  const lines = ['Pedido;Lead Time (h);Cycle Time (h)', ...features.map((f) => `"${safe(f.title).replace(/"/g, '""')}";${comma(f.leadTimeHours ?? '')};${comma(f.cycleTimeHours ?? '')}`)];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: 'metricas-roadflow.csv' });
  link.click();
  URL.revokeObjectURL(url);
}

function Bar({ label, hours, max }) {
  return (
    <div className="bar-row">
      <span>{label}</span>
      <div className="bar" aria-hidden="true">
        <i style={{ width: `${hours && max ? Math.max((hours / max) * 100, 2) : 0}%` }} />
      </div>
      <span>{duration(hours)}</span>
    </div>
  );
}

// UC6 / US6 (M6): Lead Time e Cycle Time dos pedidos concluídos, só para o Scrum Master.
// shortcut: só exporta CSV (não PDF) e não filtra por equipa nem por sprint (US6 CA2 e CA3); acrescentar quando houver equipas e sprints.
export default function Dashboard({ api }) {
  const fetchMetrics = useCallback(() => api.getMetrics(), [api]);
  const { items: metrics, error, reload } = useList(fetchMetrics);

  if (error) {
    return (
      <div className="state" role="alert">
        <p>Não foi possível carregar as métricas.</p>
        <button type="button" onClick={reload}>
          Tentar novamente
        </button>
      </div>
    );
  }
  if (metrics === null) return <p className="state">A carregar métricas…</p>;

  const max = Math.max(0, ...metrics.features.map((f) => f.leadTimeHours ?? 0));
  return (
    <section>
      <h2>Dashboard</h2>
      <div className="metrics">
        <div className="metric">
          <span>Lead Time médio</span>
          <strong>{duration(metrics.averageLeadTimeHours)}</strong>
          <small>da submissão até Concluída</small>
        </div>
        <div className="metric">
          <span>Cycle Time médio</span>
          <strong>{duration(metrics.averageCycleTimeHours)}</strong>
          <small>de Em desenvolvimento até Concluída</small>
        </div>
        <div className="metric">
          <span>Pedidos concluídos</span>
          <strong>{metrics.completed}</strong>
        </div>
      </div>

      {metrics.completed === 0 ? (
        <div className="state">
          <p>Ainda não há pedidos concluídos.</p>
          <p className="muted">As métricas aparecem quando o developer concluir o primeiro pedido.</p>
        </div>
      ) : (
        <>
          <h3>Por pedido</h3>
          <ul className="bars">
            {metrics.features.map((f) => (
              <li key={f.id}>
                <strong>{f.title}</strong>
                <Bar label="Lead Time" hours={f.leadTimeHours} max={max} />
                <Bar label="Cycle Time" hours={f.cycleTimeHours} max={max} />
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => exportCsv(metrics.features)}>
            Exportar CSV
          </button>
        </>
      )}
    </section>
  );
}
