import { useState } from 'react';
import { forgotPassword, login, register, resetPassword } from './api.js';

const NO_CONNECTION = 'Não foi possível ligar à API. Confirme que o backend está a correr.';
const FIELD = { name: 'O nome', email: 'O email', password: 'A palavra-passe', role: 'O perfil' };
const fieldMessage = (field, serverMessage) =>
  serverMessage === 'obrigatório' ? `${FIELD[field]} é obrigatório.` : serverMessage === 'inválido' ? `${FIELD[field]} não é válido.` : `${FIELD[field]}: ${serverMessage}.`;

function PasswordField({ id, value, onChange, hint, error, autoComplete, label = 'Palavra-passe' }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <div className="field-head">
        <label htmlFor={id}>{label}</label>
        <button type="button" className="link muted" aria-pressed={shown} onClick={() => setShown((s) => !s)}>
          {shown ? 'Esconder' : 'Mostrar'}
        </button>
      </div>
      <input
        id={id}
        type={shown ? 'text' : 'password'}
        value={value}
        autoComplete={autoComplete}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <p className="hint">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

// Ecrã "Entrar".
export function Login({ onSession, onCreateAccount, onForgot }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setSending(true);
    setError(null);
    try {
      const { status, body } = await login({ email, password, remember });
      if (status === 200) onSession(body, remember);
      else setError(status === 401 ? 'Email ou palavra-passe incorretos.' : 'Não foi possível entrar. Tente novamente.');
    } catch {
      setError(NO_CONNECTION);
    } finally {
      setSending(false);
    }
  }

  return (
    <form noValidate onSubmit={submit}>
      <h1>Entrar</h1>
      <div className="field">
        <label htmlFor="login-email">Email</label>
        <input id="login-email" type="email" autoComplete="email" placeholder="nome@empresa.pt" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <PasswordField id="login-password" value={password} onChange={setPassword} autoComplete="current-password" />
      <label className="check">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        Manter sessão iniciada
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="primary" disabled={sending}>
        {sending ? 'A entrar…' : 'Entrar'}
      </button>
      <div className="auth-links">
        <button type="button" className="link muted" onClick={onForgot}>
          Esqueci-me da palavra-passe
        </button>
        <button type="button" className="link" onClick={onCreateAccount}>
          Criar conta
        </button>
      </div>
    </form>
  );
}

// Ecrã "Criar conta".
// A conta nova é sempre de Cliente; os outros perfis são atribuídos pela equipa.
export function Register({ onSession, onLogin }) {
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [sending, setSending] = useState(false);
  const set = (field) => (value) => setForm((f) => ({ ...f, [field]: value }));

  async function submit(event) {
    event.preventDefault();
    setSending(true);
    setErrors({});
    setFailure(null);
    try {
      const { status, body } = await register({ ...form, remember: true });
      if (status === 201) onSession(body, true);
      else if (status === 400 && body?.fields) setErrors(Object.fromEntries(Object.entries(body.fields).map(([f, m]) => [f, fieldMessage(f, m)])));
      else if (status === 409) setErrors({ email: 'Já existe uma conta com este email.' });
      else setFailure('Não foi possível criar a conta. Tente novamente.');
    } catch {
      setFailure(NO_CONNECTION);
    } finally {
      setSending(false);
    }
  }

  return (
    <form noValidate onSubmit={submit}>
      <h1>Criar conta</h1>
      <div className="field">
        <label htmlFor="register-name">Nome</label>
        <input id="register-name" autoComplete="name" value={form.name} aria-invalid={Boolean(errors.name)} onChange={(e) => set('name')(e.target.value)} />
        {errors.name && (
          <p className="error" role="alert">
            {errors.name}
          </p>
        )}
      </div>
      <div className="field">
        <label htmlFor="register-email">Email</label>
        <input id="register-email" type="email" autoComplete="email" value={form.email} aria-invalid={Boolean(errors.email)} onChange={(e) => set('email')(e.target.value)} />
        {errors.email && (
          <p className="error" role="alert">
            {errors.email}
          </p>
        )}
      </div>
      <PasswordField id="register-password" value={form.password} onChange={set('password')} hint="Pelo menos 8 caracteres." error={errors.password} autoComplete="new-password" />
      {failure && (
        <p className="error" role="alert">
          {failure}
        </p>
      )}
      <button type="submit" className="primary" disabled={sending}>
        {sending ? 'A criar…' : 'Criar conta'}
      </button>
      <div className="auth-links">
        <span className="muted">Já tem conta?</span>
        <button type="button" className="link" onClick={onLogin}>
          Entrar
        </button>
      </div>
    </form>
  );
}

// Ecrã "Esqueci-me da palavra-passe": pede o email e o servidor envia a ligação para repor. A resposta é sempre a mesma,
// por isso este ecrã também não diz se o email tem conta.
export function ForgotPassword({ onBack }) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!email.trim()) return setError('O email é obrigatório.');
    setSending(true);
    setError(null);
    try {
      const { status } = await forgotPassword(email);
      if (status === 202) setSent(true);
      else setError(status === 429 ? 'Já pediu várias vezes. Tente daqui a alguns minutos.' : 'Não foi possível enviar o pedido. Tente novamente.');
    } catch {
      setError(NO_CONNECTION);
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div>
        <h1>Verifique o seu email</h1>
        <p className="notice ok" role="status">
          Se existir uma conta com o email <strong>{email.trim()}</strong>, enviámos-lhe uma ligação para repor a palavra-passe. A ligação vale uma hora e só pode ser usada uma vez.
        </p>
        <p className="hint">Não chegou? Veja o spam, ou peça outra ligação.</p>
        <div className="auth-links">
          <button type="button" className="link" onClick={() => setSent(false)}>
            Pedir outra
          </button>
          <button type="button" className="link" onClick={onBack}>
            Voltar a entrar
          </button>
        </div>
      </div>
    );
  }
  return (
    <form noValidate onSubmit={submit}>
      <h1>Repor a palavra-passe</h1>
      <p className="muted" style={{ marginBottom: 16 }}>
        Escreva o email da sua conta e enviamos-lhe uma ligação para escolher uma palavra-passe nova.
      </p>
      <div className="field">
        <label htmlFor="forgot-email">Email</label>
        <input id="forgot-email" type="email" autoComplete="email" placeholder="nome@empresa.pt" value={email} aria-invalid={Boolean(error)} onChange={(e) => setEmail(e.target.value)} />
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="primary" disabled={sending}>
        {sending ? 'A enviar…' : 'Enviar ligação'}
      </button>
      <div className="auth-links">
        <button type="button" className="link" onClick={onBack}>
          Voltar a entrar
        </button>
      </div>
    </form>
  );
}

// A ligação do email abre este ecrã: escolhe-se a palavra-passe nova. A ligação vale uma vez e uma hora.
export function ResetPassword({ token, onDone, onRequestNew }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState(null);
  const [expired, setExpired] = useState(false);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (password !== confirm) return setError('As palavras-passe não coincidem.');
    setSending(true);
    setError(null);
    try {
      const { status, body } = await resetPassword(token, password);
      if (status === 204) setDone(true);
      else if (status === 400 && body?.fields?.password) setError(fieldMessage('password', body.fields.password));
      else if (status === 400) setExpired(true);
      else setError(status === 429 ? 'Demasiadas tentativas. Tente daqui a alguns minutos.' : 'Não foi possível repor a palavra-passe. Tente novamente.');
    } catch {
      setError(NO_CONNECTION);
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <div>
        <h1>Palavra-passe alterada</h1>
        <p className="notice ok" role="status">
          Já pode entrar com a palavra-passe nova. As sessões abertas antes foram terminadas.
        </p>
        <button type="button" className="primary" onClick={onDone}>
          Entrar
        </button>
      </div>
    );
  }
  if (expired) {
    return (
      <div>
        <h1>Ligação inválida</h1>
        <p className="notice bad" role="alert">
          Esta ligação já foi usada ou expirou. Peça uma nova.
        </p>
        <button type="button" className="primary" onClick={onRequestNew}>
          Pedir nova ligação
        </button>
      </div>
    );
  }
  return (
    <form noValidate onSubmit={submit}>
      <h1>Escolha a palavra-passe nova</h1>
      <PasswordField id="reset-password" label="Palavra-passe nova" value={password} onChange={setPassword} hint="Pelo menos 8 caracteres." autoComplete="new-password" />
      <PasswordField id="reset-confirm" label="Repita a palavra-passe" value={confirm} onChange={setConfirm} autoComplete="new-password" error={error} />
      <button type="submit" className="primary" disabled={sending}>
        {sending ? 'A guardar…' : 'Guardar palavra-passe'}
      </button>
    </form>
  );
}

// Entrar, Criar conta e recuperar a palavra-passe, no cartão central do protótipo.
// A ligação do email traz ?reset=<token>: lê-se uma vez e tira-se logo do endereço, para não ficar no histórico do browser.
const takeResetToken = () => {
  const token = new URLSearchParams(globalThis.location?.search ?? '').get('reset');
  if (token) globalThis.history?.replaceState(null, '', globalThis.location.pathname);
  return token;
};

export default function AuthScreens({ onSession }) {
  const [resetToken] = useState(takeResetToken);
  const [mode, setMode] = useState(resetToken ? 'reset' : 'login');
  const screens = {
    login: <Login onSession={onSession} onCreateAccount={() => setMode('register')} onForgot={() => setMode('forgot')} />,
    register: <Register onSession={onSession} onLogin={() => setMode('login')} />,
    forgot: <ForgotPassword onBack={() => setMode('login')} />,
    reset: <ResetPassword token={resetToken} onDone={() => setMode('login')} onRequestNew={() => setMode('forgot')} />,
  };
  return (
    <div className="auth">
      <div className="auth-card">
        <div className="brand">RoadFlow</div>
        {screens[mode]}
      </div>
      <p className="auth-foot">Engenharia de Software · UBI 2026/27</p>
    </div>
  );
}
