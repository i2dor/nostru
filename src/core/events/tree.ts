import { nip19 } from 'nostr-tools';
import { parseNIP10 } from './nip10';
import { COMMENT_KIND } from './nip22';

type Post = { id: string; kind?: number; created_at?: number; content?: string; tags: string[][] };

// Relays refuse a question about anything else
export const isId = (id: string | undefined): id is string => /^[0-9a-f]{64}$/.test(id ?? '');

// The posts that this one shows inside itself. Many apps also name them in an e tag, as if it answered them.
function quotedIds({ content, tags }: Post): Set<string> {
  const ids = new Set(tags.filter(t => t[0] === 'q').map(t => t[1]));
  for (const [link] of (content ?? '').matchAll(/(?:note1|nevent1)[a-z0-9]+/g)) {
    try {
      const found = nip19.decode(link);
      if (found.type === 'note') ids.add(found.data);
      if (found.type === 'nevent') ids.add(found.data.id);
    } catch { /* not a link */ }
  }
  return ids;
}

// The posts above this one in the talk. A post that is only mentioned or quoted is not one of them.
export function answeredIds(event: Post): string[] {
  const quoted = event.kind === COMMENT_KIND ? new Set<string>() : quotedIds(event);
  const ids = event.tags
    .filter(([name, id, , mark]) => name === 'e' && isId(id) && id !== event.id && (mark === 'root' || mark === 'reply' || (mark !== 'mention' && !quoted.has(id))))
    .map(t => t[1]);
  return [...new Set(ids)];
}

// The post that this one answers. Comments (NIP-22) name it in the small e, notes (NIP-10) with a marker or by order.
export function answeredId(event: Post): string | undefined {
  if (event.kind === COMMENT_KIND) return event.tags.find(t => t[0] === 'e' && isId(t[1]))?.[1];
  const above = answeredIds(event);
  const { reply, root } = parseNIP10(event.tags.filter(t => t[0] === 'e' && above.includes(t[1])));
  return (reply ?? root)?.id;
}

export interface Branch<T> { event: T; answers: Branch<T>[] }

// Each answer under the post that it answers. The newest talk comes first, and inside of it the answers stand in the
// order they came. An answer to something that is not here stands alone.
export function treeOf<T extends Post>(events: T[]): Branch<T>[] {
  const branches = new Map(events.map(event => [event.id, { event, answers: [] } as Branch<T>]));
  const talks: Branch<T>[] = [];
  for (const branch of branches.values()) {
    const above = answeredId(branch.event);
    ((above !== undefined && above !== branch.event.id && branches.get(above)?.answers) || talks).push(branch);
  }
  const at = (branch: Branch<T>) => branch.event.created_at ?? 0;
  for (const { answers } of branches.values()) answers.sort((a, b) => at(a) - at(b));
  return talks.sort((a, b) => at(b) - at(a));
}

export const countAnswers = (branch: Branch<unknown>): number => branch.answers.reduce((sum, answer) => sum + 1 + countAnswers(answer), 0);
