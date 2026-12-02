// Carregamento: três barras cinzentas em vez de texto solto num ecrã vazio. O texto fica para quem usa leitor de ecrã.
export default function Loading({ label = 'A carregar…' }) {
  return (
    <div className="loading" role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <i />
      <i />
      <i />
    </div>
  );
}
