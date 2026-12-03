import type { Source } from './contracts';

/** Full Markdown reference citations are reserved for stored source IDs. */
export function getCitationIds(body: string): string[] {
  return [...new Set([...body.matchAll(/\[[^\]\n]+\]\[([^\]\n]+)\]/g)].map(match => match[1]))];
}

export function validateCitations(body: string, sources: Pick<Source, 'id'>[]): string[] {
  if (/^\s{0,3}\[[^\]\n]+\]:/m.test(body)) return ['Source reference definitions are generated automatically; remove definitions from the recipe or note.'];
  const available = new Set(sources.map(source => source.id));
  return getCitationIds(body).filter(id => !available.has(id)).map(id => `Citation source "${id}" is not included.`);
}

/** Citations open the source panel; original URLs are displayed in that panel. */
export function resolveSourceReferences(body: string, sources: Pick<Source, 'id'>[], anchorPrefix = 'source-'): string {
  if (!/^[a-zA-Z0-9_-]*$/.test(anchorPrefix)) throw new Error('Invalid source anchor prefix.');
  const definitions = sources.map(source => `[${source.id}]: #${anchorPrefix}${source.id}`).join('\n');
  return definitions ? `${body}\n\n${definitions}\n` : body;
}

export const withSourceReferences = resolveSourceReferences;
