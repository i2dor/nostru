import type { DecryptedMessage, Reaction, TalkMessage } from './types';

const LIKES: Record<string, string> = { '': '👍', '+': '👍', '-': '👎' };
const MAX_EMOJI = 24; // code units; a longer one is not an emoji

// The messages that their own author took back
export function goneIn(items: DecryptedMessage[]): Set<string> {
  const byId = new Map(items.map(item => [item.id, item]));
  const gone = new Set<string>();
  for (const item of items) {
    if (item.type !== 'deletion') continue;
    for (const id of item.about ?? []) if (byId.get(id)?.from === item.from) gone.add(id);
  }
  return gone;
}

// Puts reactions on the messages they are about, and leaves out what its author took back.
// Only the people of a conversation can react in it, and nobody can take back what another person wrote.
export function talkOf(items: DecryptedMessage[], me: string): TalkMessage[] {
  const gone = goneIn(items);
  const messages = new Map<string, TalkMessage>();
  for (const item of items) if (!item.type && !gone.has(item.id)) messages.set(item.id, { ...item, reactions: [] });
  for (const item of [...items].sort((a, b) => a.timestamp - b.timestamp)) {
    if (item.type !== 'reaction' || gone.has(item.id)) continue;
    const message = messages.get(item.about?.[0] ?? '');
    const emoji = LIKES[item.content.trim()] ?? item.content.trim();
    if (message && emoji.length <= MAX_EMOJI && (item.from === me || message.people.includes(item.from))) {
      message.reactions.push({ emoji, from: item.from, id: item.id });
    }
  }
  return [...messages.values()];
}

export interface ReactionGroup { emoji: string; people: string[]; mine: string[] } // mine: the ids to take back

export function groupReactions(reactions: Reaction[], me: string): ReactionGroup[] {
  const groups = new Map<string, ReactionGroup>();
  for (const { emoji, from, id } of reactions) {
    const group = groups.get(emoji) ?? { emoji, people: [], mine: [] };
    if (!group.people.includes(from)) group.people.push(from);
    if (from === me) group.mine.push(id);
    groups.set(emoji, group);
  }
  return [...groups.values()];
}
