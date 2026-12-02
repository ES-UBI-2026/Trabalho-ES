import { useEffect, useRef, useState } from 'react';

// Menu do utilizador, como o do Jira: um clique no nome (ou no avatar) abre "Perfil" e "Terminar sessão".
// Fecha ao clicar fora, com Escape ou ao escolher uma opção.
export default function UserMenu({ user, onProfile, onLogout, className, children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (action) => () => {
    setOpen(false);
    action();
  };

  return (
    <div className="usermenu" ref={ref}>
      <button type="button" className={className} aria-haspopup="menu" aria-expanded={open} aria-label={`Menu de ${user.name}`} onClick={() => setOpen((o) => !o)}>
        {children}
      </button>
      {open && (
        <ul className="usermenu-list" role="menu" aria-label={`Menu de ${user.name}`}>
          <li role="none">
            <button type="button" role="menuitem" onClick={choose(onProfile)}>
              Perfil
            </button>
          </li>
          <li role="none">
            <button type="button" role="menuitem" onClick={choose(onLogout)}>
              Terminar sessão
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
