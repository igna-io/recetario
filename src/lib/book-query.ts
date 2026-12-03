import type { SearchInput } from './contracts';

export function bookHref({ query, tag, cursor }: SearchInput = {}, demo = false) {
  const params = new URLSearchParams();
  if (query) params.set('query', query);
  if (tag) params.set('tag', tag);
  if (cursor !== undefined) params.set('cursor', String(cursor));
  const search = params.toString();
  return `${demo ? '/demo' : '/'}${search ? `?${search}` : ''}`;
}
