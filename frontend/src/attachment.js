export const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;
export const ACCEPT = 'image/png,image/jpeg,application/pdf,text/plain';

export const formatSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

// Valida no browser o que o servidor também valida (aqui só para avisar logo): devolve a mensagem ou null.
export function checkFile(file) {
  if (!ACCEPT.split(',').includes(file.type)) return 'Anexo: só PNG, JPEG, PDF ou texto.';
  if (file.size === 0) return 'Anexo: o ficheiro está vazio.';
  if (file.size > MAX_ATTACHMENT_BYTES) return 'Anexo: máximo 2 MB.';
  return null;
}

// O ficheiro vai em base64 dentro do JSON do pedido.
export async function toAttachment(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { name: file.name, type: file.type, data: btoa(binary) };
}
