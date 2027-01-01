import type { Unread } from '../store/unread';

export type Sign = 'message' | 'zap' | 'answer' | 'reaction' | 'repost';
type NoteSign = Exclude<Sign, 'message'>;

export interface News { count: number; kinds: Sign[]; words: string[] } // kinds: in the order of NAMES, each once

export const NO_NEWS: News = { count: 0, kinds: [], words: [] };

const NAMES: Record<Sign, [one: string, many: string]> = {
  message: ['new message', 'new messages'],
  zap: ['zap', 'zaps'],
  answer: ['answer or mention', 'answers or mentions'],
  reaction: ['reaction', 'reactions'],
  repost: ['repost', 'reposts'],
};

export function signOf(kind: number): NoteSign {
  if (kind === 9735) return 'zap';
  if (kind === 7) return 'reaction';
  if (kind === 6 || kind === 16) return 'repost';
  return 'answer';
}

// What is new, for the icon
export function newsOf({ notes, messages }: Unread): News {
  const counts = new Map<Sign, number>(messages > 0 ? [['message', messages]] : []);
  for (const { sign } of notes) counts.set(sign, (counts.get(sign) ?? 0) + 1);
  const kinds = (Object.keys(NAMES) as Sign[]).filter(kind => counts.has(kind));
  return {
    count: notes.length + messages,
    kinds,
    words: kinds.map(kind => `${counts.get(kind)} ${NAMES[kind][counts.get(kind) === 1 ? 0 : 1]}`),
  };
}
