import { useState } from 'react';
import { ROLE_TITLE } from './labels.js';
import { useList } from './useFeatures.js';
import Loading from './Loading.jsx';

const ROLES = ['CUSTOMER', 'PRODUCT_OWNER', 'SOFTWARE_DEVELOPER', 'SCRUM_MASTER', 'ADMIN'];

// Administração: só o Administrador. Vê todas as contas e atribui o perfil a cada uma.
// Quem cria conta fica sempre Cliente; é aqui que passa a Product Owner, developer, Scrum Master ou Administrador.
export default function Admin({ api, user }) {
  const users = useList(api.listUsers);
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(null); // id da conta a guardar

  async function change(account, role) {
    setNotice(null);
    setSaving(account.id);
    try {
      const { status, body } = await api.setUserRole(account.id, role);
      if (status === 200) {
        users.setItems((list) => list.map((u) => (u.id === account.id ? { ...u, role: body.role } : u)));
        setNotice({ kind: 'ok', text: `${account.name} passou a ${ROLE_TITLE[role]}.` });
      } else {
        setNotice({ kind: 'error', text: status === 409 || status === 403 ? body?.message : 'Não foi possível mudar o perfil. Tente novamente.' });
      }
    } catch {
      setNotice({ kind: 'error', text: 'Não foi possível mudar o perfil. Tente novamente.' });
    } finally {
      setSaving(null);
    }
  }

  if (users.error) {
    return (
      <div className="state" role="alert">
        <p>Não foi possível carregar as contas.</p>
        <button type="button" onClick={users.reload}>
          Tentar novamente
        </button>
      </div>
    );
  }
  if (users.items === null) return <Loading label="A carregar contas…" />;

  return (
    <section>
      <h2>Administração</h2>
      <p className="muted" style={{ marginBottom: 16 }}>
        Atribua o perfil de cada conta. Quem cria conta começa como Cliente. A mudança vale logo: a pessoa só tem de voltar a entrar.
      </p>
      {notice && (
        <p className={`notice ${notice.kind === 'ok' ? 'ok' : 'bad'}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
          {notice.text}
        </p>
      )}
      <div className="table-wrap">
        <table>
          <caption className="sr-only">Contas e perfis</caption>
          <thead>
            <tr>
              <th>Nome</th>
              <th>Email</th>
              <th>Perfil</th>
            </tr>
          </thead>
          <tbody>
            {users.items.map((u) => (
              <tr key={u.id}>
                <td className="title">
                  <strong>{u.name}</strong>
                </td>
                <td>{u.email}</td>
                <td>
                  <select
                    aria-label={`Perfil de ${u.name}`}
                    value={u.role}
                    disabled={u.id === user.id || saving === u.id}
                    title={u.id === user.id ? 'Não pode alterar o seu próprio perfil' : undefined}
                    onChange={(e) => change(u, e.target.value)}
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_TITLE[r]}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
