import { formatSize } from './attachment.js';

// US2 CA4: ligação para descarregar o anexo de um pedido (o cookie de sessão vai sozinho; só a equipa e o autor o conseguem).
export default function AttachmentLink({ feature }) {
  const a = feature.attachment;
  if (!a) return null;
  return (
    <p className="muted">
      Anexo:{' '}
      <a href={`/api/features/${feature.id}/attachment`} download={a.name}>
        {a.name}
      </a>{' '}
      ({formatSize(a.size)})
    </p>
  );
}
