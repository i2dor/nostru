import type { Unread } from '../store/unread';

// The names are those of the pictures in public/icon/sign
export type Sign = 'message' | 'zap' | 'answer' | 'reaction' | 'repost' | 'news';
type NoteSign = Exclude<Sign, 'message' | 'news'>;

export interface News { count: number; sign: Sign | null; words: string[] }

export const NO_NEWS: News = { count: 0, sign: null, words: [] };

const NAMES: Record<Exclude<Sign, 'news'>, [one: string, many: string]> = {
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

// What is new, for the icon. It has room for one sign, so news of several kinds share a bell.
export function newsOf({ notes, messages }: Unread): News {
  const counts = new Map<Exclude<Sign, 'news'>, number>(messages > 0 ? [['message', messages]] : []);
  for (const { sign } of notes) counts.set(sign, (counts.get(sign) ?? 0) + 1);
  const kinds = (Object.keys(NAMES) as (keyof typeof NAMES)[]).filter(kind => counts.has(kind));
  return {
    count: notes.length + messages,
    sign: kinds.length > 1 ? 'news' : kinds[0] ?? null,
    words: kinds.map(kind => `${counts.get(kind)} ${NAMES[kind][counts.get(kind) === 1 ? 0 : 1]}`),
  };
}
