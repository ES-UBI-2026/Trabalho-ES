import { useState } from 'react';
import { points } from './labels.js';
import { useFeatures, useList } from './useFeatures.js';
import Loading from './Loading.jsx';

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
// "15 Dez", como no protótipo (a data vem como AAAA-MM-DD).
const shortDate = (iso) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const ON_RELEASE = ['APROVADO', 'EM_DESENVOLVIMENTO', 'CONCLUIDA'];
const sumPoints = (features) => features.reduce((total, f) => total + (f.effort ?? 0), 0);

function fieldMessage(field, serverMessage) {
  if (field === 'title') return serverMessage === 'obrigatório' ? 'O título é obrigatório.' : `Título: ${serverMessage}.`;
  return serverMessage === 'obrigatória' ? 'A data de release é obrigatória.' : 'A data de release é inválida.';
}

// UC8 / US8 (M8): a PO cria milestones e agrupa nelas funcionalidades aprovadas.
// Como no Jira, arrasta-se o cartão para a coluna da milestone (ou de volta para "Sem milestone"). Também se pode escolher o
// cartão e depois o destino, para quem não usa o rato.
export default function Milestones({ api }) {
  const milestones = useList(api.listMilestones);
  const features = useFeatures(api);
  const [selected, setSelected] = useState(null); // id da funcionalidade escolhida para mover
  const [dragging, setDragging] = useState(null); // id do cartão que se está a arrastar
  const [over, setOver] = useState(null); // coluna por cima da qual está o cartão ('none' ou o id da milestone)
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [releaseDate, setReleaseDate] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [editing, setEditing] = useState(null); // { id, title, releaseDate }
  const [editErrors, setEditErrors] = useState({});

  async function create(event) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    setErrorMessage(null);
    try {
      const { status, body } = await api.createMilestone({ title, releaseDate });
      if (status === 201) {
        setTitle('');
        setReleaseDate('');
        setCreating(false);
        milestones.reload(); // US8 CA1: a milestone aparece no Roadmap
      } else if (status === 400 && body?.fields) {
        setErrors(body.fields);
      } else {
        setErrorMessage('Não foi possível guardar. Tente novamente.');
      }
    } catch {
      setErrorMessage('Não foi possível guardar. Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  function startEdit(m) {
    setEditing({ id: m.id, title: m.title, releaseDate: m.releaseDate });
    setEditErrors({});
    setErrorMessage(null);
  }

  async function saveEdit(event) {
    event.preventDefault();
    setSaving(true);
    setEditErrors({});
    setErrorMessage(null);
    try {
      const { status, body } = await api.updateMilestone(editing.id, { title: editing.title, releaseDate: editing.releaseDate });
      if (status === 200) {
        setEditing(null);
        milestones.reload();
      } else if (status === 400 && body?.fields) {
        setEditErrors(body.fields);
      } else {
        setErrorMessage('Não foi possível guardar. Tente novamente.');
      }
    } catch {
      setErrorMessage('Não foi possível guardar. Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(m) {
    setErrorMessage(null);
    if (!window.confirm(`Apagar a milestone "${m.title}"?`)) return;
    try {
      const { status, body } = await api.deleteMilestone(m.id);
      if (status === 204) {
        if (editing?.id === m.id) setEditing(null);
        milestones.reload();
      } else if (status === 409) {
        setErrorMessage(body?.message ?? 'Esta milestone tem pedidos associados: retire-os primeiro.');
      } else {
        setErrorMessage('Não foi possível apagar a milestone. Tente novamente.');
      }
    } catch {
      setErrorMessage('Não foi possível apagar a milestone. Tente novamente.');
    }
  }

  // milestoneId null: de volta para "Sem milestone". O cartão vem do arrastar (featureId) ou da escolha por clique.
  async function moveTo(milestoneId, featureId = selected) {
    setErrorMessage(null);
    const current = features.items.find((f) => f.id === featureId);
    if (!current || (current.milestoneId ?? null) === milestoneId) return;
    try {
      const { status } = milestoneId
        ? await api.assignToMilestone(milestoneId, featureId)
        : await api.unassignFromMilestone(current.milestoneId, featureId);
      if (status === 200 || status === 204) {
        setSelected(null);
        milestones.reload(); // US8 CA2: a funcionalidade fica agrupada e o progresso atualiza
        features.reload();
      } else {
        setErrorMessage('Não foi possível guardar. Tente novamente.');
      }
    } catch {
      setErrorMessage('Não foi possível guardar. Tente novamente.');
    }
  }

  if (milestones.error || features.error) {
    return (
      <div className="state" role="alert">
        <p>Não foi possível carregar as milestones.</p>
        <button
          type="button"
          onClick={() => {
            milestones.reload();
            features.reload();
          }}
        >
          Tentar novamente
        </button>
      </div>
    );
  }
  if (milestones.items === null || features.items === null) return <Loading label="A carregar milestones…" />;

  // Aprovados, em desenvolvimento ou concluídos (como na API): atribuir ao sprint não impede escolher a release.
  const unassigned = features.items.filter((f) => ON_RELEASE.includes(f.status) && !f.milestoneId);
  const chosen = features.items.find((f) => f.id === selected);

  // Cada coluna aceita cartões largados em cima dela.
  const dropZone = (column, milestoneId) => ({
    className: over === column ? 'col drop' : 'col',
    onDragOver: (e) => {
      if (!dragging) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setOver(column);
    },
    onDragLeave: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setOver(null);
    },
    onDrop: (e) => {
      e.preventDefault();
      const id = e.dataTransfer.getData('text/plain') || dragging;
      setDragging(null);
      setOver(null);
      if (id) moveTo(milestoneId, id);
    },
  });

  const featureItem = (f) => (
    <li
      key={f.id}
      draggable
      className={dragging === f.id ? 'dragging' : undefined}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', f.id);
        setDragging(f.id);
      }}
      onDragEnd={() => {
        setDragging(null);
        setOver(null);
      }}
    >
      <button type="button" draggable className="item" aria-pressed={selected === f.id} onClick={() => setSelected(selected === f.id ? null : f.id)}>
        <span>{f.title}</span>
        <span className="pts">{f.effort ?? 0}</span>
      </button>
    </li>
  );

  return (
    <section>
      <div className="row between">
        <h2>Milestones</h2>
        <button type="button" className="primary" aria-expanded={creating} onClick={() => setCreating((c) => !c)}>
          Nova milestone
        </button>
      </div>

      {creating && (
        <form noValidate className="new-milestone" onSubmit={create}>
          <div className="field">
            <label htmlFor="milestone-title">Título</label>
            <input id="milestone-title" value={title} maxLength={100} placeholder="Ex.: Release 1.2" aria-invalid={Boolean(errors.title)} onChange={(e) => setTitle(e.target.value)} />
            {errors.title && (
              <p className="error" role="alert">
                {fieldMessage('title', errors.title)}
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor="milestone-date">Data de release</label>
            <input id="milestone-date" type="date" min="2020-01-01" max="2100-12-31" value={releaseDate} aria-invalid={Boolean(errors.releaseDate)} onChange={(e) => setReleaseDate(e.target.value)} />
            {errors.releaseDate && (
              <p className="error" role="alert">
                {fieldMessage('releaseDate', errors.releaseDate)}
              </p>
            )}
          </div>
          <button type="submit" className="primary" disabled={saving}>
            Criar milestone
          </button>
        </form>
      )}

      {errorMessage && (
        <p className="error" role="alert">
          {errorMessage}
        </p>
      )}

      <div className="columns">
        <div {...dropZone('none', null)}>
          <div className="col-head">
            <strong>Sem milestone</strong>
            <span>{points(sumPoints(unassigned))}</span>
          </div>
          {unassigned.length === 0 ? (
            <p className="empty">Sem funcionalidades</p>
          ) : (
            <ul className="col-list">{unassigned.map(featureItem)}</ul>
          )}
          {chosen?.milestoneId && (
            <p style={{ marginTop: 8 }}>
              <button type="button" className="small" aria-label="Mover para Sem milestone" onClick={() => moveTo(null)}>
                Mover para aqui
              </button>
            </p>
          )}
        </div>

        {milestones.items.map((m) => {
          const inside = features.items.filter((f) => f.milestoneId === m.id);
          return (
            <div key={m.id} {...dropZone(m.id, m.id)}>
              <div className="col-head">
                <strong>{m.title}</strong>
                <span>
                  {shortDate(m.releaseDate)} · {points(sumPoints(inside))}
                </span>
              </div>
              {editing?.id === m.id ? (
                <form noValidate className="inline-form" aria-label={`Editar ${m.title}`} onSubmit={saveEdit}>
                  <div className="field">
                    <label htmlFor={`edit-milestone-title-${m.id}`}>Título</label>
                    <input
                      id={`edit-milestone-title-${m.id}`}
                      value={editing.title}
                      maxLength={100}
                      aria-invalid={Boolean(editErrors.title)}
                      onChange={(e) => setEditing((cur) => ({ ...cur, title: e.target.value }))}
                    />
                    {editErrors.title && (
                      <p className="error" role="alert">
                        {fieldMessage('title', editErrors.title)}
                      </p>
                    )}
                  </div>
                  <div className="field">
                    <label htmlFor={`edit-milestone-date-${m.id}`}>Data de release</label>
                    <input
                      id={`edit-milestone-date-${m.id}`}
                      type="date"
                      min="2020-01-01"
                      max="2100-12-31"
                      value={editing.releaseDate}
                      aria-invalid={Boolean(editErrors.releaseDate)}
                      onChange={(e) => setEditing((cur) => ({ ...cur, releaseDate: e.target.value }))}
                    />
                    {editErrors.releaseDate && (
                      <p className="error" role="alert">
                        {fieldMessage('releaseDate', editErrors.releaseDate)}
                      </p>
                    )}
                  </div>
                  <div className="row">
                    <button type="submit" className="small primary" disabled={saving}>
                      Guardar
                    </button>
                    <button type="button" className="small" onClick={() => setEditing(null)}>
                      Cancelar
                    </button>
                  </div>
                </form>
              ) : (
                <div className="row" style={{ marginBottom: 8 }}>
                  <button type="button" className="small" aria-label={`Editar ${m.title}`} onClick={() => startEdit(m)}>
                    Editar
                  </button>
                  <button type="button" className="small" aria-label={`Apagar ${m.title}`} onClick={() => remove(m)}>
                    Apagar
                  </button>
                </div>
              )}
              <progress value={m.progress} max="100" aria-label={`Progresso de ${m.title}`} />
              {inside.length === 0 ? (
                <p className="empty">Sem funcionalidades</p>
              ) : (
                <ul className="col-list">{inside.map(featureItem)}</ul>
              )}
              {chosen && chosen.milestoneId !== m.id && (
                <p style={{ marginTop: 8 }}>
                  <button type="button" className="small" aria-label={`Mover para ${m.title}`} onClick={() => moveTo(m.id)}>
                    Mover para aqui
                  </button>
                </p>
              )}
            </div>
          );
        })}
      </div>

      <p className="hint" style={{ marginTop: 16 }}>
        {chosen ? `Escolha a milestone de destino de “${chosen.title}”.` : 'Arraste uma funcionalidade para a milestone, ou selecione-a para a mover.'}
      </p>
      {milestones.items.length === 0 && <p className="hint">Ainda não há milestones. Crie uma para agrupar funcionalidades.</p>}
    </section>
  );
}
