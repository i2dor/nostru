import type { NDKFilter } from '@nostr-dev-kit/ndk';

export type Scope = 'everyone' | 'network' | 'follows';

const MAX_PEOPLE = 1000;
const AUTHORS_PER_FILTER = 250;

// The same question, only about these people. null: ask nothing (the list is not here yet, or it is empty).
// An author that the user typed is more exact than any list.
export function inScope(filter: NDKFilter, scope: Scope, people: string[] | null): NDKFilter[] | null {
  if (scope === 'everyone' || filter.authors) return [filter];
  if (!people?.length) return null;
  const out: NDKFilter[] = [];
  const authors = people.slice(0, MAX_PEOPLE);
  for (let i = 0; i < authors.length; i += AUTHORS_PER_FILTER) out.push({ ...filter, authors: authors.slice(i, i + AUTHORS_PER_FILTER) });
  return out;
}

// Leaves out what holds one of these words. The relays have no common way to do it, so it happens here.
export function without<T extends { content: string; tags: string[][] }>(events: T[], words: string): T[] {
  const unwanted = words.toLowerCase().split(/[\s,]+/).filter(Boolean);
  if (unwanted.length === 0) return events.slice();
  return events.filter(event => {
    const named = event.tags.filter(t => t[0] === 'title' || t[0] === 'summary' || t[0] === 't').map(t => t[1] ?? '');
    const text = [event.content, ...named].join('\n').toLowerCase();
    return !unwanted.some(word => text.includes(word));
  });
}
