import { useState } from 'react';
import { CATEGORIES } from './labels.js';

const MAX_TITLE = 100;
const MAX_DESCRIPTION = 500;
const REQUIRED = { title: 'O título é obrigatório.', description: 'A descrição é obrigatória.' };
const LABEL = { title: 'Título', description: 'Descrição', category: 'Categoria' };

const fieldMessage = (field, serverMessage) =>
  serverMessage === 'obrigatório' ? REQUIRED[field] : `${LABEL[field]}: ${serverMessage}.`;

// UC1 / US2: formulário curto para o Customer submeter um pedido.
export default function SubmitFeatureForm({ api, onViewList }) {
  const [category, setCategory] = useState('IDEA');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [errors, setErrors] = useState({});
  const [duplicates, setDuplicates] = useState(null);
  const [failed, setFailed] = useState(false);

  async function submit(confirm = false) {
    setSending(true);
    setSent(false);
    setFailed(false);
    setErrors({});
    setDuplicates(null);
    try {
      const { status, body } = await api.submitFeature({ title, description, category }, { confirm });
      if (status === 201) {
        setSent(true); // US2 CA1
        setTitle('');
        setDescription('');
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
      <h2>Sugerir uma funcionalidade</h2>
      <p className="muted">Tem uma ideia? Conte-nos por palavras suas.</p>

      <fieldset className="chips">
        <legend>Categoria</legend>
        {CATEGORIES.map(({ value, label }) => (
          <label key={value} className={category === value ? 'chip chip-on' : 'chip'}>
            <input type="radio" name="category" value={value} checked={category === value} onChange={() => setCategory(value)} />
            {label}
          </label>
        ))}
      </fieldset>

      <div className="field">
        <label htmlFor="title">Título</label>
        <input
          id="title"
          value={title}
          maxLength={MAX_TITLE}
          placeholder="O que precisa? (ex.: Modo escuro)"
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
          rows={5}
          value={description}
          maxLength={MAX_DESCRIPTION}
          placeholder="Explique como isto o ajudaria…"
          aria-invalid={Boolean(errors.description)}
          aria-describedby={errors.description ? 'description-error' : undefined}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div className="counter">
          {description.length}/{MAX_DESCRIPTION}
        </div>
        {errors.description && (
          <p id="description-error" className="error" role="alert">
            {fieldMessage('description', errors.description)}
          </p>
        )}
      </div>

      {duplicates && (
        <div className="warning" role="alert">
          <p>Já existe um pedido com um título igual ou muito semelhante:</p>
          <ul>
            {duplicates.map((d) => (
              <li key={d.id}>{d.title}</li>
            ))}
          </ul>
          <div className="row">
            <button type="button" className="secondary" onClick={() => setDuplicates(null)}>
              Cancelar
            </button>
            <button type="button" disabled={sending} onClick={() => submit(true)}>
              Submeter na mesma
            </button>
          </div>
        </div>
      )}

      {sent && (
        <div className="success" role="status">
          <p>Obrigado! O seu pedido foi enviado.</p>
          {onViewList && (
            <button type="button" className="secondary" onClick={onViewList}>
              Ver pedidos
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
        {sending ? 'A enviar…' : 'Submeter pedido'}
      </button>
    </form>
  );
}
