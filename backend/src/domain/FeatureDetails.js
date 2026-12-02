import { ValidationError } from './errors.js';

export const MAX_STORY = 500;
export const MAX_CRITERIA = 10;
export const MAX_CRITERION = 200;
export const MAX_LINKS = 5;
export const MAX_LINK = 300;

const isWebLink = (s) => {
  try {
    return ['http:', 'https:'].includes(new URL(s).protocol);
  } catch {
    return false;
  }
};

// M7: valida a história, os critérios e as ligações. Só ligações http(s): um "javascript:" num href seria um ataque.
export function createFeatureDetails({ story = '', criteria = [], links = [] } = {}) {
  const fields = {};
  const text = typeof story === 'string' ? story.trim() : null;
  if (text === null || text.length > MAX_STORY) fields.story = `máximo ${MAX_STORY} caracteres`;

  const list = (value, max, maxLength) =>
    Array.isArray(value) && value.length <= max && value.every((v) => typeof v === 'string' && v.trim() && v.trim().length <= maxLength)
      ? value.map((v) => v.trim())
      : null;
  const crit = list(criteria, MAX_CRITERIA, MAX_CRITERION);
  if (!crit) fields.criteria = `até ${MAX_CRITERIA} critérios, cada um com no máximo ${MAX_CRITERION} caracteres`;
  const urls = list(links, MAX_LINKS, MAX_LINK);
  if (!urls || !urls.every(isWebLink)) fields.links = `até ${MAX_LINKS} ligações http ou https`;

  if (Object.keys(fields).length) throw new ValidationError(fields);
  return { story: text || null, criteria: crit, links: urls };
}
