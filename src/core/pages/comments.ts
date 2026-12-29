import type { NostrEvent } from 'nostr-tools';
import { COMMENT_KIND } from '../events/nip22';
import { pageAddress, pageKey } from './address';

const HIGHLIGHT = 9802;

type Comment = Pick<NostrEvent, 'id' | 'pubkey' | 'kind' | 'created_at' | 'tags' | 'content'>;

const MAX_LENGTH = 10_000;
const first = (event: Pick<Comment, 'tags'>, name: string) => event.tags.find(t => t[0] === name)?.[1];

// The page that a comment (NIP-22) or a highlight (NIP-84) is about, or null when it is about something else
export function pageOf(event: { kind?: number; tags: string[][] }): string | null {
  if (event.kind === HIGHLIGHT) {
    const named = event.tags.filter(t => t[0] === 'r' && t[2] !== 'mention' && /^https?:/i.test(t[1] ?? ''));
    return pageAddress((named.find(t => t[2] === 'source') ?? named[0])?.[1]);
  }
  return event.kind === COMMENT_KIND && first(event, 'K') === 'web' ? pageAddress(first(event, 'I')) : null;
}

// What Nostru keeps: comments on web pages, and words that were highlighted there
export function isPageComment(event: Comment, now = Date.now() / 1000): boolean {
  return !!pageOf(event) && event.content.trim() !== '' && event.content.length <= MAX_LENGTH && event.created_at <= now + 600;
}

export function pageCommentTags(page: string): string[][] {
  return [['I', page], ['K', 'web'], ['i', page], ['k', 'web']];
}

// How many comments of these people each page has
export function countByPage(events: Comment[], people: Set<string>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const event of events) {
    const key = people.has(event.pubkey) ? pageKey(pageOf(event) ?? undefined) : null;
    if (key) counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

// The post that a talk is under (NIP-22), when that is not a web page, such as a highlight
export const postOf = (event: { tags: string[][] }): string => first(event, 'E') ?? '';

// These, and what they answer: an answer alone says little, also when the one before it is from someone unknown
export function withAnswered<T extends { id: string; tags: string[][] }>(events: T[], others: T[]): T[] {
  const out = new Map(events.map(event => [event.id, event]));
  const byId = new Map(others.map(event => [event.id, event]));
  for (const event of out.values()) {
    for (const [name, id] of event.tags) {
      const answered = name === 'e' || name === 'E' ? byId.get(id) : undefined;
      if (answered) out.set(id, answered); // the loop comes to it too
    }
  }
  return [...out.values()];
}
