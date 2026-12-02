import { useCallback } from 'react';
import { ROLE_TITLE } from './labels.js';
import { useList } from './useFeatures.js';
import Loading from './Loading.jsx';

// Perfil de um membro da equipa (a ligação de uma menção com @, US7 CA2): nome, perfil e equipas.
export default function Profile({ api, id, onBack }) {
  const fetchPerson = useCallback(() => api.getPerson(id), [api, id]);
  const { items: person, error, reload } = useList(fetchPerson);

  return (
    <section>
      <p className="crumb">
        <button type="button" onClick={onBack}>
          Voltar
        </button>{' '}
        / Perfil
      </p>
      {error ? (
        <div className="state" role="alert">
          <p>Não foi possível carregar o perfil.</p>
          <button type="button" onClick={reload}>
            Tentar novamente
          </button>
        </div>
      ) : person === null ? (
        <Loading label="A carregar o perfil…" />
      ) : (
        <>
          <h2>{person.name}</h2>
          <dl className="panel">
            <dt>Perfil</dt>
            <dd>{ROLE_TITLE[person.role] ?? person.role}</dd>
            <dt>Equipas</dt>
            <dd>{person.teams.length === 0 ? '—' : person.teams.map((t) => t.name).join(', ')}</dd>
          </dl>
        </>
      )}
    </section>
  );
}
