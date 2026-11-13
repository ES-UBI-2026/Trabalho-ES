import { useCallback, useState } from 'react';
import { STATUS_LABEL } from './labels.js';
import { useList } from './useFeatures.js';

// shortcut: não há perfis de utilizador; mostra-se o identificador sem o prefixo de desenvolvimento.
const authorName = (id) => id.replace(/^dev-/, '').replace(/^./, (c) => c.toUpperCase());
const when = (iso) => new Date(iso).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' });

// UC7 / US7: comentários numa funcionalidade, no mesmo ecrã da descrição.
export default function FeatureComments({ api, feature, onBack }) {
  const fetchComments = useCallback(() => api.listComments(feature.id), [api, feature.id]);
  const { items, error, reload } = useList(fetchComments);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState(null); // 'empty' | 'failed'

  async function send() {
    setSending(true);
    setProblem(null);
    try {
      const { status } = await api.addComment(feature.id, text);
      if (status === 201) {
        setText(''); // US7 CA1: o comentário fica guardado e visível
        reload();
      } else {
        setProblem(status === 400 ? 'empty' : 'failed');
      }
    } catch {
      setProblem('failed');
    } finally {
      setSending(false);
    }
  }

  return (
    <section>
      <button type="button" className="secondary back" onClick={onBack}>
        ← Voltar
      </button>
      <h2>{feature.title}</h2>
      <p className="muted">{feature.description}</p>
      <span className="badge">{STATUS_LABEL[feature.status] ?? feature.status}</span>

      <h3>Comentários</h3>
      {error && (
        <div className="state" role="alert">
          <p>Não foi possível carregar os comentários.</p>
          <button type="button" onClick={reload}>
            Tentar novamente
          </button>
        </div>
      )}
      {!error && items === null && <p className="state">A carregar comentários…</p>}
      {items?.length === 0 && <p className="muted">Ainda não há comentários.</p>}
      {items?.length > 0 && (
        <ul className="comments">
          {items.map((c) => (
            <li key={c.id} className="comment">
              <div className="comment-meta">
                <strong>{authorName(c.authorId)}</strong> <span className="muted">{when(c.createdAt)}</span>
              </div>
              <p>{c.text}</p>
            </li>
          ))}
        </ul>
      )}

      <div className="field">
        <label htmlFor="comment-text">Comentário</label>
        <textarea
          id="comment-text"
          rows={3}
          value={text}
          maxLength={1000}
          placeholder="Escreva um comentário…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === 'Enter' && send()}
        />
        <div className="counter">Ctrl + Enter para comentar</div>
      </div>
      {problem === 'empty' && (
        <p className="error" role="alert">
          O comentário não pode estar vazio.
        </p>
      )}
      {problem === 'failed' && (
        <p className="error" role="alert">
          Não foi possível comentar. Tente novamente.
        </p>
      )}
      <button type="button" className="primary" disabled={sending} onClick={send}>
        {sending ? 'A enviar…' : 'Comentar'}
      </button>
    </section>
  );
}
