import { useState } from 'react';
import { CATEGORIES, TAGS } from './labels.js';
import { ACCEPT, checkFile, toAttachment } from './attachment.js';
import { Input } from '@/components/ui/input';

const MAX_TITLE = 100;
const MAX_DESCRIPTION = 500;
const REQUIRED = { title: 'O título é obrigatório.', description: 'A descrição é obrigatória.' };
const LABEL = { title: 'Título', description: 'Descrição', category: 'Categoria', tags: 'Tags' };

const fieldMessage = (field, serverMessage) =>
  serverMessage === 'obrigatório' ? REQUIRED[field] : `${LABEL[field]}: ${serverMessage}.`;

// UC1 / US2 (M2) e I-04: formulário para submeter um pedido novo ou editar um existente (com feature preenchida).
export default function SubmitFeatureForm({ api, onViewMine, feature = null, onSaved, onCancel }) {
  const editing = Boolean(feature);
  const [category, setCategory] = useState(feature?.category ?? 'INTERFACE');
  const [tags, setTags] = useState(feature?.tags ?? []);
  const [title, setTitle] = useState(feature?.title ?? '');
  const [description, setDescription] = useState(feature?.description ?? '');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [errors, setErrors] = useState({});
  const [duplicates, setDuplicates] = useState(null);
  const [failed, setFailed] = useState(null);
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);

  function pickFile(e) {
    const chosen = e.target.files[0] ?? null;
    const problem = chosen && checkFile(chosen);
    if (problem) {
      setErrors({ attachment: problem });
      setFile(null);
      setFileKey((k) => k + 1);
    } else {
      setErrors((current) => ({ ...current, attachment: undefined }));
      setFile(chosen);
    }
  }

  const toggleTag = (value) => setTags((list) => (list.includes(value) ? list.filter((t) => t !== value) : [...list, value]));

  async function submit(confirm = false) {
    setSending(true);
    setSent(false);
    setFailed(null);
    setErrors({});
    setDuplicates(null);
    try {
      const payload = { title, description, category, tags };
      if (!editing && file) payload.attachment = await toAttachment(file);
      const { status, body } = editing
        ? await api.editFeature(feature.id, payload, { confirm })
        : await api.submitFeature(payload, { confirm });
      if (!editing && status === 201) {
        setSent(true); // US2 CA1
        setTitle('');
        setDescription('');
        setTags([]);
        setFile(null);
        setFileKey((k) => k + 1); // limpa o campo do ficheiro
      } else if (editing && status === 200) {
        onSaved?.(body);
      } else if ((status === 400 || status === 413) && body?.fields) {
        setErrors(body.fields); // US2 CA2
      } else if (status === 409 && body?.duplicates) {
        setDuplicates(body.duplicates); // US2 CA3
      } else if (editing && (status === 403 || status === 409) && body?.message) {
        setFailed(body.message);
      } else {
        setFailed(editing ? 'Não foi possível guardar as alterações. Tente novamente.' : 'Não foi possível enviar o pedido. Tente novamente.');
      }
    } catch {
      setFailed(editing ? 'Não foi possível guardar as alterações. Tente novamente.' : 'Não foi possível enviar o pedido. Tente novamente.');
    } finally {
      setSending(false);
    }
  }

  const Heading = editing ? 'h3' : 'h2';

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
    >
      <Heading>{editing ? 'Editar pedido' : 'Novo pedido'}</Heading>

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

      {!editing && (
        <div className="field">
          <label htmlFor="attachment">Anexo (opcional: PNG, JPEG, PDF ou texto, até 2 MB)</label>
          <Input
            key={fileKey}
            id="attachment"
            type="file"
            accept={ACCEPT}
            aria-invalid={Boolean(errors.attachment)}
            aria-describedby={errors.attachment ? 'attachment-error' : undefined}
            className="h-auto cursor-pointer border-dashed bg-muted/40 py-2.5 text-muted-foreground hover:bg-muted file:mr-3 file:h-8 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:text-sm file:font-medium file:text-foreground"
            onChange={pickFile}
          />
          {errors.attachment && (
            <p id="attachment-error" className="error" role="alert">
              {errors.attachment.startsWith('Anexo') ? errors.attachment : `Anexo: ${errors.attachment}.`}
            </p>
          )}
        </div>
      )}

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
              {editing ? 'Guardar na mesma' : 'Submeter na mesma'}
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
          {failed}
        </p>
      )}

      <div className="row">
        {editing && onCancel && (
          <button type="button" onClick={onCancel}>
            Cancelar
          </button>
        )}
        <button type="submit" className="primary" disabled={sending}>
          {sending ? (editing ? 'A guardar…' : 'A enviar…') : editing ? 'Guardar alterações' : 'Submeter'}
        </button>
      </div>
    </form>
  );
}
