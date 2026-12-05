import { useCallback, useState } from 'react';
import { buildPdf } from './pdf.js';
import { useList } from './useFeatures.js';
import Loading from './Loading.jsx';

const NO_LIST = () => Promise.resolve({ status: 200, body: [] });

// Horas até 2 dias; depois, dias com uma casa decimal (vírgula, como em português).
const comma = (n) => String(n).replace('.', ',');
const duration = (hours) => (hours == null ? '—' : hours < 48 ? `${comma(hours)} h` : `${comma(Math.round((hours / 24) * 10) / 10)} dias`);
// O Excel interpreta uma célula que começa por = + - @ como fórmula.
const safe = (text) => (/^[=+\-@]/.test(text) ? `'${text}` : text);

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  URL.revokeObjectURL(url);
}

const cell = (text) => `"${safe(String(text)).replace(/"/g, '""')}"`;
const dateOf = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-PT') : '—');
const STATUS = [
  ['EM_ANALISE', 'em análise'],
  ['APROVADO', 'aprovados'],
  ['EM_DESENVOLVIMENTO', 'em desenvolvimento'],
  ['CONCLUIDA', 'concluídos'],
  ['REJEITADO', 'rejeitados'],
];
// Pedidos, decisões, roadmap e releases, para o ecrã, o CSV e o PDF. Um campo que falte conta como zero.
const counts = (m) => ({
  submitted: m.submitted ?? { total: 0, byStatus: {} },
  decisions: m.decisions ?? { approved: 0, rejected: 0 },
  roadmap: m.roadmapProgress ?? { total: 0, completed: 0, percent: 0 },
  releases: m.releases ?? [],
});
const byStatusText = (byStatus) => STATUS.map(([key, label]) => `${byStatus[key] ?? 0} ${label}`).join(' · ');

function exportCsv(metrics) {
  const { submitted, decisions, roadmap, releases } = counts(metrics);
  const lines = [
    'Métrica;Valor',
    `Pedidos submetidos;${submitted.total}`,
    ...STATUS.map(([key, label]) => `${cell(`Pedidos ${label}`)};${submitted.byStatus[key] ?? 0}`),
    `Aprovados;${decisions.approved}`,
    `Rejeitados;${decisions.rejected}`,
    `Progresso do roadmap (%);${roadmap.percent}`,
    `Pedidos no roadmap;${roadmap.total}`,
    `Concluídos no roadmap;${roadmap.completed}`,
    '',
    'Release;Data;Pedidos;Concluídos;Progresso (%)',
    ...releases.map((r) => `${cell(r.title)};${dateOf(r.releaseDate)};${r.total};${r.completed};${r.percent}`),
    '',
    'Pedido;Lead Time (h);Cycle Time (h)',
    ...metrics.features.map((f) => `${cell(f.title)};${comma(f.leadTimeHours ?? '')};${comma(f.cycleTimeHours ?? '')}`),
  ];
  download(new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), 'metricas-roadflow.csv');
}

// US6 CA2: o relatório em PDF mostra o que está no ecrã (os mesmos filtros e valores).
function exportPdf(metrics, filterText) {
  const { submitted, decisions, roadmap, releases } = counts(metrics);
  const lines = [
    filterText,
    `Gerado em ${new Date().toLocaleDateString('pt-PT')}`,
    '',
    `Lead Time médio: ${duration(metrics.averageLeadTimeHours)} (da submissão até Concluída)`,
    `Cycle Time médio: ${duration(metrics.averageCycleTimeHours)} (de Em desenvolvimento até Concluída)`,
    `Pedidos concluídos: ${metrics.completed}`,
    `Pedidos submetidos: ${submitted.total}`,
    `    ${byStatusText(submitted.byStatus)}`,
    `Aprovados vs rejeitados: ${decisions.approved} aprovados, ${decisions.rejected} rejeitados`,
    `Progresso do roadmap: ${roadmap.percent} % (${roadmap.completed} de ${roadmap.total} concluídos)`,
    '',
    ...(releases.length ? ['Features por release', ...releases.map((r) => `${r.title} (${dateOf(r.releaseDate)}): ${r.completed} de ${r.total} concluídos, ${r.percent} %`), ''] : []),
    ...(metrics.teams?.length ? ['Carga por equipa', ...metrics.teams.map((t) => `${t.name}: ${t.points} de ${t.capacityPoints} pts  |  ${t.inProgress} em desenvolvimento  |  ${t.completed} concluídos`), ''] : []),
    'Pedido  |  Lead Time  |  Cycle Time',
    ...metrics.features.map((f) => `${f.title}  |  ${duration(f.leadTimeHours)}  |  ${duration(f.cycleTimeHours)}`),
  ];
  download(new Blob([buildPdf({ title: 'RoadFlow - Métricas', lines })], { type: 'application/pdf' }), 'metricas-roadflow.pdf');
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

// UC6 / US6 (M6): as 7 métricas do enunciado (pedidos submetidos, aprovados vs rejeitados, features por release, Lead Time,
// Cycle Time, carga por equipa e progresso do roadmap), só para o Scrum Master.
// Os filtros por equipa e por sprint (CA3) atualizam os números e o que se exporta (CA2, em CSV ou PDF).
export default function Dashboard({ api }) {
  const [teamId, setTeamId] = useState('');
  const [sprintId, setSprintId] = useState('');
  const teams = useList(api.listTeams ?? NO_LIST);
  const sprints = useList(api.listSprints ?? NO_LIST);
  const fetchMetrics = useCallback(() => api.getMetrics({ teamId: teamId || undefined, sprintId: sprintId || undefined }), [api, teamId, sprintId]);
  const { items: metrics, error, reload } = useList(fetchMetrics);

  const nameOf = (list, id, all) => (id ? (list.items ?? []).find((x) => x.id === id)?.name ?? id : all);
  const filterText = `Equipa: ${nameOf(teams, teamId, 'todas')}  |  Sprint: ${nameOf(sprints, sprintId, 'todos')}`;

  const filters = (
    <div className="filters">
      <select aria-label="Filtrar por equipa" value={teamId} onChange={(e) => setTeamId(e.target.value)}>
        <option value="">Todas as equipas</option>
        {(teams.items ?? []).map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      <select aria-label="Filtrar por sprint" value={sprintId} onChange={(e) => setSprintId(e.target.value)}>
        <option value="">Todos os sprints</option>
        {(sprints.items ?? []).map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </div>
  );

  if (error) {
    return (
      <section>
        <h2>Dashboard</h2>
        {filters}
        <div className="state" role="alert">
          <p>Não foi possível carregar as métricas.</p>
          <button type="button" onClick={reload}>
            Tentar novamente
          </button>
        </div>
      </section>
    );
  }

  const max = Math.max(0, ...(metrics?.features ?? []).map((f) => f.leadTimeHours ?? 0));
  const c = metrics && counts(metrics);
  const exportable = metrics && (metrics.completed > 0 || c.submitted.total > 0);
  return (
    <section>
      <h2>Dashboard</h2>
      {filters}
      {metrics === null ? (
        <Loading label="A carregar métricas…" />
      ) : (
        <>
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
            <div className="metric">
              <span>Pedidos submetidos</span>
              <strong>{c.submitted.total}</strong>
              <small>{byStatusText(c.submitted.byStatus)}</small>
            </div>
            <div className="metric">
              <span>Aprovados vs rejeitados</span>
              <strong>
                {c.decisions.approved} / {c.decisions.rejected}
              </strong>
              <small>
                {c.decisions.approved} aprovados · {c.decisions.rejected} rejeitados
              </small>
            </div>
            <div className="metric">
              <span>Progresso do roadmap</span>
              <strong>{c.roadmap.percent} %</strong>
              <small>
                {c.roadmap.completed} de {c.roadmap.total} pedidos do roadmap concluídos
              </small>
            </div>
          </div>

          <h3>Features por release</h3>
          {c.releases.length === 0 ? (
            <p className="muted">Ainda não há milestones. A Product Owner cria-as no ecrã Milestones.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Release</th>
                  <th>Data</th>
                  <th className="num">Pedidos</th>
                  <th className="num">Concluídos</th>
                  <th>Progresso</th>
                </tr>
              </thead>
              <tbody>
                {c.releases.map((r) => (
                  <tr key={r.id}>
                    <td>{r.title}</td>
                    <td>{dateOf(r.releaseDate)}</td>
                    <td className="num">{r.total}</td>
                    <td className="num">{r.completed}</td>
                    <td>
                      <div className="release-progress">
                        <div className="bar" aria-hidden="true">
                          <i style={{ width: `${r.percent}%` }} />
                        </div>
                        <span>{r.percent} %</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {metrics.teams?.length > 0 && (
            <>
              <h3>Carga por equipa</h3>
              <ul className="bars">
                {metrics.teams.map((t) => (
                  <li key={t.id}>
                    <strong>{t.name}</strong>
                    <div className="bar-row">
                      <span>{t.points} de {t.capacityPoints} pts</span>
                      <div className="bar" aria-hidden="true">
                        <i style={{ width: `${t.capacityPoints ? Math.min((t.points / t.capacityPoints) * 100, 100) : 0}%` }} />
                      </div>
                      <span>
                        {t.inProgress} em desenvolvimento · {t.completed} concluídos
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}

          {metrics.completed === 0 ? (
            <div className="state">
              <p>{teamId || sprintId ? 'Nenhum pedido concluído com estes filtros.' : 'Ainda não há pedidos concluídos.'}</p>
              <p className="muted">{teamId || sprintId ? 'Tente outra equipa ou outro sprint.' : 'As métricas aparecem quando o developer concluir o primeiro pedido.'}</p>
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
            </>
          )}

          {exportable && (
            <div className="row">
              <button type="button" onClick={() => exportCsv(metrics)}>
                Exportar CSV
              </button>
              <button type="button" onClick={() => exportPdf(metrics, filterText)}>
                Exportar PDF
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
