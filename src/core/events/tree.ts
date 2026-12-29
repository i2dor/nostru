import { parseNIP10 } from './nip10';
import { COMMENT_KIND } from './nip22';

type Post = { id: string; kind?: number; created_at?: number; tags: string[][] };

// The post that this one answers. Comments (NIP-22) name it in the small e, notes (NIP-10) with a marker or by order.
export function answeredId(event: Post): string | undefined {
  if (event.kind === COMMENT_KIND) return event.tags.find(t => t[0] === 'e')?.[1];
  const { reply, root } = parseNIP10(event.tags);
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
