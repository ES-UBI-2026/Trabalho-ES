import { test, expect } from 'vitest';
import { buildPdf } from './pdf.js';

const text = (bytes) => String.fromCharCode(...bytes);

test('o PDF tem cabeçalho, fim e o texto, com acentos em Latin-1', () => {
  const pdf = text(buildPdf({ title: 'RoadFlow - Métricas', lines: ['Equipa: Alfa', 'Pedido ação | 3 h'] }));
  expect(pdf.startsWith('%PDF-1.4')).toBe(true);
  expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
  expect(pdf).toContain('(RoadFlow - M\xe9tricas) Tj'); // "é" é um byte (233)
  expect(pdf).toContain('(Pedido a\xe7\xe3o | 3 h) Tj');
  expect(pdf).toContain('/BaseFont /Helvetica');
});

test('a tabela xref aponta para cada objeto e o startxref para a tabela (o que um leitor de PDF confere)', () => {
  const pdf = text(buildPdf({ title: 'T', lines: Array.from({ length: 100 }, (_, i) => `linha ${i}`) }));
  const xrefAt = Number(/startxref\n(\d+)\n%%EOF/.exec(pdf)[1]);
  expect(pdf.slice(xrefAt, xrefAt + 4)).toBe('xref');
  const entries = [...pdf.slice(xrefAt).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
  expect(entries.length).toBeGreaterThan(5);
  entries.forEach((offset, i) => expect(pdf.slice(offset, offset + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
});

test('muitas linhas passam a várias páginas, e sem linhas há uma página', () => {
  const pages = (lines) => Number(/\/Count (\d+)/.exec(text(buildPdf({ title: 'T', lines })))[1]);
  expect(pages([])).toBe(1);
  expect(pages(Array(44).fill('x'))).toBe(1);
  expect(pages(Array(45).fill('x'))).toBe(2);
  expect(pages(Array(100).fill('x'))).toBe(3);
});

test('os parênteses e a barra são protegidos, as aspas curvas e os carateres estranhos não partem o ficheiro', () => {
  const pdf = text(buildPdf({ title: 'T', lines: ['Modo (escuro) \\ “noite” — 日本'] }));
  expect(pdf).toContain('(Modo \\(escuro\\) \\\\ "noite" - ??) Tj');
});

test('uma linha muito comprida é cortada em vez de sair da página', () => {
  const pdf = text(buildPdf({ title: 'T', lines: ['x'.repeat(300)] }));
  expect(pdf).toContain(`(${'x'.repeat(89)}...) Tj`);
});
