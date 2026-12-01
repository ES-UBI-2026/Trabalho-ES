// US7 CA2: encontra no texto as menções "@Nome" de utilizadores registados.
// Compara o nome inteiro, sem maiúsculas, e só se o nome não continuar com letras ("@Ana" não menciona a Anabela).
// Os nomes mais compridos vêm primeiro e o que já foi mencionado sai do texto, para "@Ana Maria" não mencionar também a "Ana".
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function findMentions(text, people) {
  const found = [];
  let rest = text;
  for (const person of [...people].sort((a, b) => b.name.length - a.name.length)) {
    const pattern = new RegExp(`(^|[^\\p{L}\\p{N}_])@${escape(person.name)}(?![\\p{L}\\p{N}_])`, 'iu');
    const match = pattern.exec(rest);
    if (!match) continue;
    found.push({ id: person.id, name: person.name });
    rest = `${rest.slice(0, match.index + match[1].length)}${' '.repeat(person.name.length + 1)}${rest.slice(match.index + match[0].length)}`;
  }
  return found;
}
