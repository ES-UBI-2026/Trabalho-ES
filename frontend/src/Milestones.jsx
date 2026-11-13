import { useState } from 'react';
import { STATUS_LABEL } from './labels.js';
import { useFeatures, useList } from './useFeatures.js';

const formatDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('pt-PT');

function fieldMessage(field, serverMessage) {
  if (field === 'title') return serverMessage === 'obrigatório' ? 'O título é obrigatório.' : `Título: ${serverMessage}.`;
  return serverMessage === 'obrigatória' ? 'A data de release é obrigatória.' : 'A data de release é inválida.';
}

// UC8 / US8: a PO cria milestones e agrupa nelas funcionalidades aprovadas.
// shortcut: a associação é feita com uma lista de escolha em vez de arrastar e largar (wireframe M8).
export default function Milestones({ api }) {
  const milestones = useList(api.listMilestones);
  const features = useFeatures(api);
  const [title, setTitle] = useState('');
  const [releaseDate, setReleaseDate] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [choice, setChoice] = useState({}); // id da funcionalidade -> id da milestone escolhida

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

  async function assign(featureId) {
    setFailed(false);
    try {
      const { status } = await api.assignToMilestone(choice[featureId], featureId);
      if (status === 200) {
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

  return (
    <section>
      <h2>Milestones</h2>

      <form noValidate className="inline-form" onSubmit={create}>
        <div className="field">
          <label htmlFor="milestone-title">Título</label>
          <input
            id="milestone-title"
            value={title}
            maxLength={100}
            placeholder="Ex.: Release 1.2"
            aria-invalid={Boolean(errors.title)}
            onChange={(e) => setTitle(e.target.value)}
          />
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

      {failed && (
        <p className="error" role="alert">
          Não foi possível guardar. Tente novamente.
        </p>
      )}

      {milestones.items.length === 0 ? (
        <p className="muted">Ainda não há milestones. Crie uma para agrupar funcionalidades.</p>
      ) : (
        <ul className="cards">
          {milestones.items.map((m) => (
            <li key={m.id} className="card milestone">
              <div className="card-body">
                <strong>{m.title}</strong>
                <p className="muted">
                  Release {formatDate(m.releaseDate)} · {m.progress}% concluída
                </p>
                <progress value={m.progress} max="100" aria-label={`Progresso de ${m.title}`} />
                {m.features.length > 0 && (
                  <ul>
                    {m.features.map((f) => (
                      <li key={f.id}>
                        {f.title} <span className="badge">{STATUS_LABEL[f.status] ?? f.status}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <h3>Aprovadas sem milestone</h3>
      {unassigned.length === 0 ? (
        <p className="muted">Não há funcionalidades aprovadas por associar.</p>
      ) : (
        <ul className="cards">
          {unassigned.map((f) => (
            <li key={f.id} className="card">
              <div className="card-body">
                <strong>{f.title}</strong>
              </div>
              <select
                aria-label={`Milestone de ${f.title}`}
                value={choice[f.id] ?? ''}
                onChange={(e) => setChoice((c) => ({ ...c, [f.id]: e.target.value }))}
              >
                <option value="">Escolher milestone…</option>
                {milestones.items.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
              <button type="button" aria-label={`Associar ${f.title}`} disabled={!choice[f.id]} onClick={() => assign(f.id)}>
                Associar
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
