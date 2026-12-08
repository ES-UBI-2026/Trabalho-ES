import { useState } from 'react';

const lines = (text) => text.split('\n').map((l) => l.trim()).filter(Boolean);
const FIELD = { story: 'História', criteria: 'Critérios', links: 'Ligações' };

// M7: a história, os critérios e as ligações (por exemplo, o pull request) do pedido. A PO e os developers editam.
export default function FeatureDetails({ api, feature, canEdit, onChange }) {
  const [editing, setEditing] = useState(false);
  const [story, setStory] = useState('');
  const [criteria, setCriteria] = useState('');
  const [links, setLinks] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [suggested, setSuggested] = useState(false);

  const criteriaList = feature.criteria ?? [];
  const linkList = feature.links ?? [];
  const empty = !feature.story && criteriaList.length === 0 && linkList.length === 0;

  // A sugestão só preenche o formulário: nada é gravado sem a pessoa carregar em "Guardar".
  async function generate() {
    setGenerating(true);
    setProblem(null);
    try {
      const { status, body } = await api.suggestStory(feature.id);
      if (status !== 200) throw new Error();
      edit();
      setStory(body.story);
      setCriteria(body.criteria.join('\n'));
      setSuggested(true);
    } catch {
      setProblem('Não foi possível gerar a sugestão. Tente novamente.');
    } finally {
      setGenerating(false);
    }
  }

  function edit() {
    setSuggested(false);
    setStory(feature.story ?? '');
    setCriteria(criteriaList.join('\n'));
    setLinks(linkList.join('\n'));
    setProblem(null);
    setEditing(true);
  }

  async function save() {
    setSaving(true);
    setProblem(null);
    try {
      const { status, body } = await api.saveDetails(feature.id, { story, criteria: lines(criteria), links: lines(links) });
      if (status === 200) {
        onChange?.({ ...feature, ...body });
        setEditing(false);
      } else if (status === 400 && body?.fields) {
        setProblem(Object.entries(body.fields).map(([field, message]) => `${FIELD[field] ?? field}: ${message}.`).join(' '));
      } else {
        setProblem('Não foi possível guardar. Tente novamente.');
      }
    } catch {
      setProblem('Não foi possível guardar. Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <div className="details">
        {suggested && <p className="muted">Sugestão automática: reveja o texto antes de guardar.</p>}
        <div className="field">
          <label htmlFor="d-story">História</label>
          <textarea id="d-story" rows={3} maxLength={500} value={story} onChange={(e) => setStory(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="d-criteria">Critérios de aceitação (um por linha)</label>
          <textarea id="d-criteria" rows={4} value={criteria} onChange={(e) => setCriteria(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="d-links">Ligações (uma por linha, http ou https)</label>
          <textarea id="d-links" rows={2} value={links} onChange={(e) => setLinks(e.target.value)} />
        </div>
        {problem && (
          <p className="error" role="alert">
            {problem}
          </p>
        )}
        <div className="row">
          <button type="button" onClick={() => setEditing(false)}>
            Cancelar
          </button>
          <button type="button" className="primary" disabled={saving} onClick={save}>
            {saving ? 'A guardar…' : 'Guardar'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="details">
      {feature.story && (
        <>
          <h3>História</h3>
          <p>{feature.story}</p>
        </>
      )}
      {criteriaList.length > 0 && (
        <>
          <h3>Critérios de aceitação</h3>
          <ul>
            {criteriaList.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </>
      )}
      {linkList.length > 0 && (
        <>
          <h3>Ligações</h3>
          <ul>
            {linkList.map((l) => (
              <li key={l}>
                <a href={l} target="_blank" rel="noopener noreferrer">
                  {l}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      {empty && canEdit && <p className="muted">Ainda sem história, critérios nem ligações.</p>}
      {canEdit && problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
      {canEdit && (
        <div className="row">
          <button type="button" className="small" onClick={edit}>
            {empty ? 'Acrescentar detalhes' : 'Editar detalhes'}
          </button>
          <button type="button" className="small" disabled={generating} onClick={generate}>
            {generating ? 'A gerar…' : 'Gerar com IA'}
          </button>
        </div>
      )}
    </div>
  );
}
