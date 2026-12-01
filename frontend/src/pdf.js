// PDF simples (texto em Helvetica, A4) feito à mão, para descarregar o relatório sem acrescentar bibliotecas.
// shortcut: só texto, sem gráficos nem tabelas desenhadas, e só os carateres do Latin-1 (os outros passam a "?");
// trocar por uma biblioteca de PDF se o relatório precisar de gráficos.
const PER_PAGE = 44;
const MAX_CHARS = 92;
const REPLACEMENTS = { '“': '"', '”': '"', '‘': "'", '’': "'", '–': '-', '—': '-', '…': '...', '€': 'EUR' };

const latin1 = (text) =>
  [...text]
    .map((ch) => REPLACEMENTS[ch] ?? (ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) < 256 ? ch : '?'))
    .join('');
const clip = (text) => (text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS - 3)}...` : text);
const escape = (text) => latin1(clip(text)).replace(/[\\()]/g, '\\$&');

// Devolve os bytes do PDF: um título e as linhas de texto, partidas em páginas.
export function buildPdf({ title, lines }) {
  const chunks = [];
  for (let i = 0; i < lines.length; i += PER_PAGE) chunks.push(lines.slice(i, i + PER_PAGE));
  if (chunks.length === 0) chunks.push([]);

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${chunks.map((_, i) => `${4 + 2 * i} 0 R`).join(' ')}] /Count ${chunks.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];
  chunks.forEach((chunk, i) => {
    const head = i === 0 ? `BT /F1 16 Tf 50 800 Td (${escape(title)}) Tj ET\n` : '';
    const body = `BT /F1 10 Tf 50 ${i === 0 ? 770 : 800} Td 14 TL ${chunk.map((line) => `(${escape(line)}) Tj T*`).join(' ')} ET`;
    const stream = head + body;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + 2 * i} 0 R >>`);
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });

  // Cada carácter é um byte (só Latin-1), por isso os deslocamentos da tabela são o comprimento do texto.
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const at = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Uint8Array.from(pdf, (c) => c.charCodeAt(0));
}
