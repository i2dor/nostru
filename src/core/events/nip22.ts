import { addressOf } from './deletion';

type Post = { id: string; pubkey: string; kind?: number; tags: string[][] };

export const COMMENT_KIND = 1111;
export const VOICE_REPLY_KIND = 1244; // the same, spoken (NIP-A0)
export const COMMENT_KINDS: number[] = [COMMENT_KIND, VOICE_REPLY_KIND];
export const isComment = (kind: number | undefined): boolean => COMMENT_KINDS.includes(kind ?? 1);

// NIP-22: a comment names the post that the talk is about in capital letters, and the one it answers in small ones
export function buildCommentTags(parent: Post): string[][] {
  const kind = String(parent.kind ?? 1);
  const address = addressOf(parent);
  const own = [
    ...(address ? [['a', address, '']] : []),
    ['e', parent.id, '', parent.pubkey],
    ['k', kind],
    ['p', parent.pubkey],
  ];
  const root = isComment(parent.kind) ? parent.tags.filter(t => /^[EAIKP]$/.test(t[0])).map(t => [...t]) : [];
  if (root.some(t => t[0] === 'K')) return [...root, ...own];
  return [
    address ? ['A', address, '', parent.pubkey] : ['E', parent.id, '', parent.pubkey],
    ['K', kind],
    ['P', parent.pubkey],
    ...own,
  ];
}
