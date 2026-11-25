import { useState } from 'react';
import { login, register } from './api.js';
import { REGISTER_ROLES } from './labels.js';

const NO_CONNECTION = 'Não foi possível ligar à API. Confirme que o backend está a correr.';
const FIELD = { name: 'O nome', email: 'O email', password: 'A palavra-passe', role: 'O perfil' };
const fieldMessage = (field, serverMessage) =>
  serverMessage === 'obrigatório' ? `${FIELD[field]} é obrigatório.` : serverMessage === 'inválido' ? `${FIELD[field]} não é válido.` : `${FIELD[field]}: ${serverMessage}.`;

function PasswordField({ id, value, onChange, hint, error, autoComplete }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <div className="field-head">
        <label htmlFor={id}>Palavra-passe</label>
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
export function Login({ onSession, onCreateAccount }) {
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
        <button type="button" className="link muted" disabled title="Ainda não disponível">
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
// shortcut: o perfil é escolhido por quem cria a conta, como no protótipo; num sistema real seria atribuído por um administrador.
export function Register({ onSession, onLogin }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'CUSTOMER' });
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
      <fieldset>
        <legend>Perfil</legend>
        <div className="row">
          {REGISTER_ROLES.map(({ value, label }) => (
            <label key={value} className={form.role === value ? 'chip on' : 'chip'}>
              <input type="radio" name="role" value={value} checked={form.role === value} onChange={() => set('role')(value)} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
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

// Entrar e Criar conta, no cartão central do protótipo.
export default function AuthScreens({ onSession }) {
  const [mode, setMode] = useState('login');
  return (
    <div className="auth">
      <div className="auth-card">
        <div className="brand">RoadFlow</div>
        {mode === 'login' ? (
          <Login onSession={onSession} onCreateAccount={() => setMode('register')} />
        ) : (
          <Register onSession={onSession} onLogin={() => setMode('login')} />
        )}
      </div>
      <p className="auth-foot">Engenharia de Software · UBI 2026/27</p>
    </div>
  );
}
