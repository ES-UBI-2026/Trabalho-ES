import { useState } from 'react';
import { CATEGORIES, TAGS } from './labels.js';

const MAX_TITLE = 100;
const MAX_DESCRIPTION = 500;
const REQUIRED = { title: 'O título é obrigatório.', description: 'A descrição é obrigatória.' };
const LABEL = { title: 'Título', description: 'Descrição', category: 'Categoria', tags: 'Tags' };

const fieldMessage = (field, serverMessage) =>
  serverMessage === 'obrigatório' ? REQUIRED[field] : `${LABEL[field]}: ${serverMessage}.`;

// UC1 / US2 (M2): formulário curto para o Customer submeter um pedido, com categoria e tags.
export default function SubmitFeatureForm({ api, onViewMine }) {
  const [category, setCategory] = useState('INTERFACE');
  const [tags, setTags] = useState([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [errors, setErrors] = useState({});
  const [duplicates, setDuplicates] = useState(null);
  const [failed, setFailed] = useState(false);

  const toggleTag = (value) => setTags((list) => (list.includes(value) ? list.filter((t) => t !== value) : [...list, value]));

  async function submit(confirm = false) {
    setSending(true);
    setSent(false);
    setFailed(false);
    setErrors({});
    setDuplicates(null);
    try {
      const { status, body } = await api.submitFeature({ title, description, category, tags }, { confirm });
      if (status === 201) {
        setSent(true); // US2 CA1
        setTitle('');
        setDescription('');
        setTags([]);
      } else if (status === 400 && body?.fields) {
        setErrors(body.fields); // US2 CA2
      } else if (status === 409 && body?.duplicates) {
        setDuplicates(body.duplicates); // US2 CA3
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setSending(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
    >
      <h2>Novo pedido</h2>

      <div className="field">
        <label htmlFor="title">Título</label>
        <input
          id="title"
          value={title}
          maxLength={MAX_TITLE}
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? 'title-error' : undefined}
          onChange={(e) => setTitle(e.target.value)}
        />
        {errors.title && (
          <p id="title-error" className="error" role="alert">
            {fieldMessage('title', errors.title)}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="description">Descrição</label>
        <textarea
          id="description"
          rows={4}
          value={description}
          maxLength={MAX_DESCRIPTION}
          aria-invalid={Boolean(errors.description)}
          aria-describedby={errors.description ? 'description-error' : undefined}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div className="hint">
          {description.length}/{MAX_DESCRIPTION}
        </div>
        {errors.description && (
          <p id="description-error" className="error" role="alert">
            {fieldMessage('description', errors.description)}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="category">Categoria</label>
        <select id="category" value={category} onChange={(e) => setCategory(e.target.value)} style={{ width: '100%' }}>
          {CATEGORIES.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <fieldset>
        <legend>Tags</legend>
        <div className="row">
          {TAGS.map(({ value, label }) => (
            <label key={value} className={tags.includes(value) ? 'chip on' : 'chip'}>
              <input type="checkbox" checked={tags.includes(value)} onChange={() => toggleTag(value)} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      {duplicates && (
        <div className="notice" role="alert">
          <p>Já existe um pedido com um título igual ou muito semelhante:</p>
          <ul>
            {duplicates.map((d) => (
              <li key={d.id}>{d.title}</li>
            ))}
          </ul>
          <div className="row">
            <button type="button" onClick={() => setDuplicates(null)}>
              Cancelar
            </button>
            <button type="button" disabled={sending} onClick={() => submit(true)}>
              Submeter na mesma
            </button>
          </div>
        </div>
      )}

      {sent && (
        <div className="notice ok" role="status">
          <p>Obrigado! O seu pedido foi enviado.</p>
          {onViewMine && (
            <button type="button" className="link" onClick={onViewMine}>
              Ver os meus pedidos
            </button>
          )}
        </div>
      )}
      {failed && (
        <p className="error" role="alert">
          Não foi possível enviar o pedido. Tente novamente.
        </p>
      )}

      <button type="submit" className="primary" disabled={sending}>
        {sending ? 'A enviar…' : 'Submeter'}
      </button>
    </form>
  );
}
