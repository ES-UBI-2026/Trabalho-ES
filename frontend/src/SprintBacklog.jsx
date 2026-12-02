import { useCallback, useState } from 'react';
import { points } from './labels.js';
import { useFeatures, useList } from './useFeatures.js';
import Loading from './Loading.jsx';

const FIELD = { name: 'Nome', startsOn: 'Início', endsOn: 'Fim', capacityPoints: 'Capacidade', memberIds: 'Developers' };
const problems = (fields) => Object.entries(fields ?? {}).map(([f, m]) => `${FIELD[f] ?? f}: ${m}`).join('. ');

function SprintForm({ initial, title = 'Novo sprint', submitLabel = 'Criar sprint', onSubmit, onCancel }) {
  const [form, setForm] = useState(initial ?? { name: '', startsOn: '', endsOn: '' });
  const [error, setError] = useState(null);
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  async function submit(e) {
    e.preventDefault();
    setError(null);
    const message = await onSubmit(form);
    if (message) setError(message);
  }
  return (
    <form className="inline-form" onSubmit={submit} noValidate aria-label={title}>
      <input aria-label="Nome do sprint" placeholder="Nome (ex.: Sprint 5)" value={form.name} onChange={set('name')} />
      <input aria-label="Início do sprint" type="date" min="2020-01-01" max="2100-12-31" value={form.startsOn} onChange={set('startsOn')} />
      <input aria-label="Fim do sprint" type="date" min="2020-01-01" max="2100-12-31" value={form.endsOn} onChange={set('endsOn')} />
      <button type="submit" className="small primary">
        {submitLabel}
      </button>
      {onCancel && (
        <button type="button" className="small" onClick={onCancel}>
          Cancelar
        </button>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function TeamForm({ developers, initial, title = 'Nova equipa', submitLabel = 'Criar equipa', onSubmit, onCancel }) {
  const [form, setForm] = useState(initial ?? { name: '', capacityPoints: '', memberIds: [] });
  const [error, setError] = useState(null);
  const toggle = (id) => setForm((f) => ({ ...f, memberIds: f.memberIds.includes(id) ? f.memberIds.filter((m) => m !== id) : [...f.memberIds, id] }));
  async function submit(e) {
    e.preventDefault();
    setError(null);
    const message = await onSubmit({ name: form.name, capacityPoints: Number(form.capacityPoints), memberIds: form.memberIds });
    if (message) setError(message);
  }
  return (
    <form className="inline-form" onSubmit={submit} noValidate aria-label={title}>
      <input aria-label="Nome da equipa" placeholder="Nome da equipa" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
      <input
        aria-label="Capacidade da equipa em pontos"
        type="number"
        min={1}
        placeholder="Pontos por sprint"
        value={form.capacityPoints}
        onChange={(e) => setForm((f) => ({ ...f, capacityPoints: e.target.value }))}
      />
      <fieldset>
        <legend>Developers</legend>
        <div className="row">
          {developers.length === 0 && <span className="muted">Ainda não há developers.</span>}
          {developers.map((d) => (
            <label key={d.id} className={form.memberIds.includes(d.id) ? 'chip on' : 'chip'}>
              <input type="checkbox" checked={form.memberIds.includes(d.id)} onChange={() => toggle(d.id)} />
              {d.name}
            </label>
          ))}
        </div>
      </fieldset>
      <button type="submit" className="small primary">
        {submitLabel}
      </button>
      {onCancel && (
        <button type="button" className="small" onClick={onCancel}>
          Cancelar
        </button>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function AssignRow({ feature, teams, disabled, onAssign }) {
  const [teamId, setTeamId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const members = teams.find((t) => t.id === teamId)?.members ?? [];
  return (
    <tr>
      <td className="title">
        <strong>{feature.title}</strong>
        <span className="muted">{feature.effort == null ? 'Sem estimativa: usa a da categoria' : points(feature.effort)}</span>
      </td>
      <td>
        <select
          aria-label={`Equipa para ${feature.title}`}
          value={teamId}
          onChange={(e) => {
            setTeamId(e.target.value);
            setAssigneeId('');
          }}
        >
          <option value="">Equipa</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </td>
      <td>
        <select aria-label={`Developer para ${feature.title}`} value={assigneeId} disabled={!teamId} onChange={(e) => setAssigneeId(e.target.value)}>
          <option value="">Qualquer da equipa</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </td>
      <td>
        <button type="button" className="small primary" aria-label={`Atribuir ${feature.title}`} disabled={disabled || !teamId} onClick={() => onAssign(feature, { teamId, assigneeId })}>
          Atribuir
        </button>
      </td>
    </tr>
  );
}

// UC3 / US3 (M3): a Product Owner planeia o sprint. Atribui pedidos aprovados a equipas; a equipa não passa a capacidade
// (pontos de esforço por sprint) e o pedido atribuído passa a "Em desenvolvimento".
export default function SprintBacklog({ api }) {
  const sprints = useList(api.listSprints);
  const developers = useList(api.listDevelopers);
  const features = useFeatures(api);
  const [chosen, setChosen] = useState(null);
  const [notice, setNotice] = useState(null);
  const [form, setForm] = useState(null); // 'sprint' | 'team' | 'edit-sprint' | { team: id } (a equipa a editar)

  const sprintId = chosen ?? sprints.items?.at(-1)?.id ?? null;
  // As equipas dependem do sprint escolhido: enquanto os sprints não chegam, o pedido fica à espera (e não se faz um pedido a mais).
  const sprintsLoaded = sprints.items !== null;
  const currentSprint = sprints.items?.find((s) => s.id === sprintId);
  const fetchTeams = useCallback(() => (sprintsLoaded ? api.listTeams(sprintId) : new Promise(() => {})), [api, sprintId, sprintsLoaded]);
  const teams = useList(fetchTeams);

  async function createSprint(data) {
    const { status, body } = await api.createSprint(data);
    if (status === 201) {
      sprints.setItems((list) => [...list, body]);
      setChosen(body.id);
      setForm(null);
      return null;
    }
    return status === 400 ? problems(body?.fields) : 'Não foi possível criar o sprint. Tente novamente.';
  }

  async function editSprint(data) {
    const { status, body } = await api.updateSprint(sprintId, data);
    if (status === 200) {
      sprints.setItems((list) => list.map((s) => (s.id === body.id ? body : s)));
      setForm(null);
      return null;
    }
    return status === 400 ? problems(body?.fields) : 'Não foi possível guardar o sprint. Tente novamente.';
  }

  async function deleteSprint(sprint) {
    setNotice(null);
    if (!window.confirm(`Apagar o sprint "${sprint.name}"?`)) return;
    try {
      const { status, body } = await api.deleteSprint(sprint.id);
      if (status === 204) {
        sprints.setItems((list) => list.filter((s) => s.id !== sprint.id));
        setChosen(null);
        setNotice({ kind: 'ok', text: `Sprint "${sprint.name}" apagado.` });
      } else {
        setNotice({ kind: 'error', text: status === 409 ? body?.message : 'Não foi possível apagar o sprint. Tente novamente.' });
      }
    } catch {
      setNotice({ kind: 'error', text: 'Não foi possível apagar o sprint. Tente novamente.' });
    }
  }

  async function editTeam(id, data) {
    const { status, body } = await api.updateTeam(id, data);
    if (status === 200) {
      teams.reload();
      setForm(null);
      return null;
    }
    if (status === 409) return body?.message;
    return status === 400 ? problems(body?.fields) : 'Não foi possível guardar a equipa. Tente novamente.';
  }

  async function deleteTeam(team) {
    setNotice(null);
    if (!window.confirm(`Apagar a equipa "${team.name}"?`)) return;
    try {
      const { status, body } = await api.deleteTeam(team.id);
      if (status === 204) {
        teams.setItems((list) => list.filter((x) => x.id !== team.id));
        setNotice({ kind: 'ok', text: `Equipa "${team.name}" apagada.` });
      } else {
        setNotice({ kind: 'error', text: status === 409 ? body?.message : 'Não foi possível apagar a equipa. Tente novamente.' });
      }
    } catch {
      setNotice({ kind: 'error', text: 'Não foi possível apagar a equipa. Tente novamente.' });
    }
  }

  async function createTeam(data) {
    const { status, body } = await api.createTeam(data);
    if (status === 201) {
      teams.reload();
      setForm(null);
      return null;
    }
    return status === 400 ? problems(body?.fields) : 'Não foi possível criar a equipa. Tente novamente.';
  }

  async function assign(feature, { teamId, assigneeId }) {
    setNotice(null);
    const failure = { kind: 'error', text: 'Não foi possível atribuir o pedido. Tente novamente.' };
    try {
      const { status, body } = await api.assignFeature(feature.id, { teamId, sprintId, ...(assigneeId ? { assigneeId } : {}) });
      if (status === 200) {
        features.setItems((list) => list.map((f) => (f.id === feature.id ? { ...f, ...body } : f)));
        teams.setItems((list) => list?.map((t) => (t.id === teamId ? { ...t, usedPoints: t.usedPoints + (body.effort ?? 0) } : t)));
        setNotice({ kind: 'ok', text: `“${feature.title}” atribuído: já está em desenvolvimento.` });
      } else if (status === 409 && body?.error === 'CAPACITY_EXCEEDED') {
        setNotice({ kind: 'error', text: `${body.message}. Escolha outra equipa ou outro sprint.` }); // US3 CA2
      } else {
        setNotice(status === 409 ? { kind: 'error', text: 'Este pedido já não está aprovado. Recarregue a página.' } : failure);
      }
    } catch {
      setNotice(failure);
    }
  }

  async function unassign(feature) {
    setNotice(null);
    const failure = { kind: 'error', text: 'Não foi possível desatribuir o pedido. Tente novamente.' };
    try {
      const { status, body } = await api.unassignFeature(feature.id);
      if (status === 200) {
        features.setItems((list) => list.map((f) => (f.id === feature.id ? { ...f, ...body } : f)));
        teams.setItems((list) => list?.map((t) => (t.id === feature.teamId ? { ...t, usedPoints: Math.max(0, t.usedPoints - (feature.effort ?? 0)) } : t)));
        setNotice({ kind: 'ok', text: `“${feature.title}” voltou a Aprovado.` });
      } else {
        setNotice(status === 409 ? { kind: 'error', text: 'Este pedido já não está em desenvolvimento. Recarregue a página.' } : failure);
      }
    } catch {
      setNotice(failure);
    }
  }

  const failed = sprints.error || features.error || developers.error;
  if (failed) {
    return (
      <div className="state" role="alert">
        <p>Não foi possível carregar o planeamento.</p>
        <button
          type="button"
          onClick={() => {
            sprints.reload();
            developers.reload();
            features.reload();
          }}
        >
          Tentar novamente
        </button>
      </div>
    );
  }
  if (sprints.items === null || features.items === null || developers.items === null) return <Loading label="A carregar o planeamento…" />;

  const teamList = teams.items ?? [];
  const nameOf = new Map(teamList.flatMap((t) => t.members.map((m) => [m.id, m.name])));
  const pending = features.items.filter((f) => f.status === 'APROVADO' && !f.teamId);
  const inSprint = features.items.filter((f) => sprintId && f.sprintId === sprintId);

  return (
    <section>
      <div className="row between">
        <h2>Sprint</h2>
        <div className="row">
          <button type="button" className="small" onClick={() => setForm(form === 'team' ? null : 'team')}>
            Nova equipa
          </button>
          <button type="button" className="small" onClick={() => setForm(form === 'sprint' ? null : 'sprint')}>
            Novo sprint
          </button>
        </div>
      </div>

      {form === 'sprint' && <SprintForm onSubmit={createSprint} />}
      {form === 'team' && <TeamForm developers={developers.items} onSubmit={createTeam} />}

      {sprints.items.length === 0 ? (
        <div className="state">
          <p>Ainda não há sprints.</p>
          <p className="muted">Crie um sprint para começar a atribuir pedidos às equipas.</p>
        </div>
      ) : (
        <>
          <div className="field">
            <label htmlFor="sprint-select">Sprint</label>
            <select id="sprint-select" value={sprintId ?? ''} onChange={(e) => setChosen(e.target.value)}>
              {sprints.items.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.startsOn} a {s.endsOn})
                </option>
              ))}
            </select>
            {currentSprint && (
              <span className="row">
                <button type="button" className="small" aria-label={`Editar o sprint ${currentSprint.name}`} onClick={() => setForm('edit-sprint')}>
                  Editar
                </button>
                <button type="button" className="small" aria-label={`Apagar o sprint ${currentSprint.name}`} onClick={() => deleteSprint(currentSprint)}>
                  Apagar
                </button>
              </span>
            )}
          </div>
          {form === 'edit-sprint' && currentSprint && (
            <SprintForm
              key={currentSprint.id}
              title="Editar sprint"
              submitLabel="Guardar sprint"
              initial={{ name: currentSprint.name, startsOn: currentSprint.startsOn, endsOn: currentSprint.endsOn }}
              onSubmit={editSprint}
              onCancel={() => setForm(null)}
            />
          )}

          {notice && (
            <p className={`notice ${notice.kind === 'ok' ? 'ok' : 'bad'}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
              {notice.text}
            </p>
          )}

          <h3>Equipas</h3>
          {teams.items === null ? (
            <p className="muted">A carregar equipas…</p>
          ) : teamList.length === 0 ? (
            <p className="muted">Ainda não há equipas. Use "Nova equipa".</p>
          ) : (
            <ul className="cards">
              {teamList.map((t) => (
                <li key={t.id} className="card">
                  {form?.team === t.id ? (
                    <TeamForm
                      title={`Editar equipa ${t.name}`}
                      submitLabel="Guardar equipa"
                      developers={developers.items}
                      initial={{ name: t.name, capacityPoints: t.capacityPoints, memberIds: t.members.map((m) => m.id) }}
                      onSubmit={(data) => editTeam(t.id, data)}
                      onCancel={() => setForm(null)}
                    />
                  ) : (
                    <>
                  <strong>{t.name}</strong>
                  <span className="muted">{t.members.map((m) => m.name).join(', ')}</span>
                  <div className="bar" aria-hidden="true">
                    <i style={{ width: `${Math.min((t.usedPoints / t.capacityPoints) * 100, 100)}%` }} />
                  </div>
                  <span>
                    {t.usedPoints} de {t.capacityPoints} pontos
                  </span>
                  <span className="row">
                    <button type="button" className="small" aria-label={`Editar a equipa ${t.name}`} onClick={() => setForm({ team: t.id })}>
                      Editar
                    </button>
                    <button type="button" className="small" aria-label={`Apagar a equipa ${t.name}`} onClick={() => deleteTeam(t)}>
                      Apagar
                    </button>
                  </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}

          <h3>Por atribuir</h3>
          {pending.length === 0 ? (
            <p className="muted">Não há pedidos aprovados por atribuir.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <caption className="sr-only">Pedidos aprovados por atribuir a uma equipa</caption>
                <thead>
                  <tr>
                    <th>Pedido</th>
                    <th>Equipa</th>
                    <th>Developer</th>
                    <th>Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {pending.map((f) => (
                    <AssignRow key={f.id} feature={f} teams={teamList} disabled={!sprintId} onAssign={assign} />
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h3>Neste sprint</h3>
          {inSprint.length === 0 ? (
            <p className="muted">Ainda não há pedidos atribuídos a este sprint.</p>
          ) : (
            <ul className="rows">
              {inSprint.map((f) => (
                <li key={f.id}>
                  <div className="body">
                    <strong>{f.title}</strong>
                    <p className="muted">
                      {teamList.find((t) => t.id === f.teamId)?.name ?? 'Equipa'} · {f.assigneeId ? (nameOf.get(f.assigneeId) ?? 'Developer') : 'Sem developer'} · {points(f.effort)}
                    </p>
                  </div>
                  <span className={`status status-${f.status}`}>{f.status === 'CONCLUIDA' ? 'Concluída' : 'Em desenvolvimento'}</span>
                  {f.status === 'EM_DESENVOLVIMENTO' && (
                    <button type="button" className="small" aria-label={`Desatribuir ${f.title}`} onClick={() => unassign(f)}>
                      Desatribuir
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
