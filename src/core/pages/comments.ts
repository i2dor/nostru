import type { NostrEvent } from 'nostr-tools';
import { COMMENT_KIND } from '../events/nip22';
import { pageAddress, pageKey } from './address';

type Comment = Pick<NostrEvent, 'id' | 'pubkey' | 'kind' | 'created_at' | 'tags' | 'content'>;

const MAX_LENGTH = 10_000;
const first = (event: Pick<Comment, 'tags'>, name: string) => event.tags.find(t => t[0] === name)?.[1];

// The page that a comment is about (NIP-22), or null when it is about something else
export function pageOf(event: { kind?: number; tags: string[][] }): string | null {
  return event.kind === COMMENT_KIND && first(event, 'K') === 'web' ? pageAddress(first(event, 'I')) : null;
}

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

export interface Placed<T> { event: T; depth: number }

// The newest talk first, and under each comment its answers in the order they came
export function inThreads<T extends Comment>(events: T[]): Placed<T>[] {
  const byId = new Map(events.map(event => [event.id, event]));
  const answers = new Map<string, T[]>();
  const roots: T[] = [];
  for (const event of byId.values()) {
    const parent = first(event, 'k') === String(COMMENT_KIND) ? first(event, 'e') : undefined;
    if (parent && parent !== event.id && byId.has(parent)) answers.set(parent, [...(answers.get(parent) ?? []), event]);
    else roots.push(event);
  }
  const out: Placed<T>[] = [];
  const placed = new Set<string>();
  const place = (event: T, depth: number) => {
    if (placed.has(event.id)) return;
    placed.add(event.id);
    out.push({ event, depth });
    for (const answer of (answers.get(event.id) ?? []).sort((a, b) => a.created_at - b.created_at)) place(answer, depth + 1);
  };
  for (const root of roots.sort((a, b) => b.created_at - a.created_at)) place(root, 0);
  return out;
}
