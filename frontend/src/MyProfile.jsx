import { initials, ROLE_TITLE, STATUS_LABEL } from './labels.js';
import { timeAgo } from './time.js';
import { useList } from './useFeatures.js';
import Loading from './Loading.jsx';

const RELATION = { assigned: 'Atribuído a mim', submitted: 'Submetido por mim' };

// O meu perfil (menu do utilizador), à maneira do Jira: faixa e avatar em cima, o trabalho recente à esquerda
// e os detalhes e as equipas à direita.
export default function MyProfile({ api }) {
  const { items: me, error, reload } = useList(api.myProfile);

  if (error) {
    return (
      <div className="state" role="alert">
        <p>Não foi possível carregar o perfil.</p>
        <button type="button" onClick={reload}>
          Tentar novamente
        </button>
      </div>
    );
  }
  if (me === null) return <Loading label="A carregar o perfil…" />;

  return (
    <section className="my-profile">
      <h2 className="sr-only">O meu perfil</h2>
      <div className="profile-banner" aria-hidden="true" />
      <div className="profile-id">
        <span className="avatar-circle xl" aria-hidden="true">
          {initials(me.name)}
        </span>
        <h3 className="profile-name">{me.name}</h3>
        <p className="profile-role">{ROLE_TITLE[me.role] ?? me.role}</p>
      </div>

      <div className="profile-cols">
        <div>
          <h4 className="profile-section">Trabalho recente</h4>
          {me.recent.length === 0 ? (
            <p className="muted">Ainda não há atividade para mostrar.</p>
          ) : (
            <ul className="recent">
              {me.recent.map((f) => (
                <li key={f.id}>
                  <div className="body">
                    <strong>{f.title}</strong>
                    <p className="muted">
                      {RELATION[f.relation]} · <span className={`status status-${f.status}`}>{STATUS_LABEL[f.status] ?? f.status}</span>
                    </p>
                  </div>
                  <span className="muted">{timeAgo(f.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside>
          <h4 className="profile-section">Detalhes</h4>
          <dl className="profile-grid">
            <dt>Email</dt>
            <dd>{me.email}</dd>
            <dt>Perfil</dt>
            <dd>{ROLE_TITLE[me.role] ?? me.role}</dd>
          </dl>

          <h4 className="profile-section">Equipas</h4>
          {me.teams.length === 0 ? (
            <div className="profile-card muted">Ainda não faz parte de nenhuma equipa.</div>
          ) : (
            <ul className="team-cards">
              {me.teams.map((t) => (
                <li key={t.id} className="profile-card">
                  <span className="team-icon" aria-hidden="true">
                    {initials(t.name)}
                  </span>
                  <strong>{t.name}</strong>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </section>
  );
}
