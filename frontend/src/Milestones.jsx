import { useState } from 'react';
import { points } from './labels.js';
import { useFeatures, useList } from './useFeatures.js';

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
// "15 Dez", como no protótipo (a data vem como AAAA-MM-DD).
const shortDate = (iso) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
const sumPoints = (features) => features.reduce((total, f) => total + (f.effort ?? 0), 0);

function fieldMessage(field, serverMessage) {
  if (field === 'title') return serverMessage === 'obrigatório' ? 'O título é obrigatório.' : `Título: ${serverMessage}.`;
  return serverMessage === 'obrigatória' ? 'A data de release é obrigatória.' : 'A data de release é inválida.';
}

// UC8 / US8 (M8): a PO cria milestones e agrupa nelas funcionalidades aprovadas.
// Como no protótipo, escolhe-se a funcionalidade e depois a milestone de destino (sem arrastar e largar).
export default function Milestones({ api }) {
  const milestones = useList(api.listMilestones);
  const features = useFeatures(api);
  const [selected, setSelected] = useState(null); // id da funcionalidade escolhida para mover
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [releaseDate, setReleaseDate] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function create(event) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    setFailed(false);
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
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  async function moveTo(milestoneId) {
    setFailed(false);
    try {
      const { status } = await api.assignToMilestone(milestoneId, selected);
      if (status === 200) {
        setSelected(null);
        milestones.reload(); // US8 CA2: a funcionalidade fica agrupada e o progresso atualiza
        features.reload();
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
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
  if (milestones.items === null || features.items === null) return <p className="state">A carregar milestones…</p>;

  const unassigned = features.items.filter((f) => f.status === 'APROVADO' && !f.milestoneId);
  const chosen = features.items.find((f) => f.id === selected);

  const featureItem = (f) => (
    <li key={f.id}>
      <button type="button" className="item" aria-pressed={selected === f.id} onClick={() => setSelected(selected === f.id ? null : f.id)}>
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
            <input id="milestone-date" type="date" value={releaseDate} aria-invalid={Boolean(errors.releaseDate)} onChange={(e) => setReleaseDate(e.target.value)} />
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

      {failed && (
        <p className="error" role="alert">
          Não foi possível guardar. Tente novamente.
        </p>
      )}

      <div className="columns">
        <div>
          <div className="col-head">
            <strong>Sem milestone</strong>
            <span>{points(sumPoints(unassigned))}</span>
          </div>
          {unassigned.length === 0 ? (
            <p className="empty">Sem funcionalidades</p>
          ) : (
            <ul className="col-list">{unassigned.map(featureItem)}</ul>
          )}
        </div>

        {milestones.items.map((m) => {
          const inside = features.items.filter((f) => f.milestoneId === m.id);
          return (
            <div key={m.id}>
              <div className="col-head">
                <strong>{m.title}</strong>
                <span>
                  {shortDate(m.releaseDate)} · {points(sumPoints(inside))}
                </span>
              </div>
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
        {chosen ? `Escolha a milestone de destino de “${chosen.title}”.` : 'Selecione uma funcionalidade para a mover.'}
      </p>
      {milestones.items.length === 0 && <p className="hint">Ainda não há milestones. Crie uma para agrupar funcionalidades.</p>}
    </section>
  );
}
