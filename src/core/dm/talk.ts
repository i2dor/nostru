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

// What was written again, from each message to the one that took its place. Nobody can replace what another person wrote.
function editsIn(items: DecryptedMessage[]): Map<string, string> {
  const byId = new Map(items.map(item => [item.id, item]));
  const edits = new Map<string, string>();
  for (const item of [...items].sort((a, b) => (a.id < b.id ? -1 : 1))) { // the same one everywhere, when two stand for one
    if (!item.edited || item.type || item.edited === item.id) continue;
    const before = byId.get(item.edited);
    if (!before || (before.from === item.from && !before.type)) edits.set(item.edited, item.id);
  }
  return edits;
}

// Puts reactions on the messages they are about, and leaves out what its author took back.
// Only the people of a conversation can react in it, and nobody can take back what another person wrote.
export function talkOf(items: DecryptedMessage[], me: string): TalkMessage[] {
  const gone = goneIn(items);
  const edits = editsIn(items);
  const ends = new Map<string, string>(); // where each one leads, so that a long chain is walked once
  const nowOf = (id: string) => {
    const way = new Set([id]);
    let end = ends.get(id) ?? id;
    for (let next = edits.get(end); next && !way.has(next); next = edits.get(end)) { way.add(next); end = ends.get(next) ?? next; }
    for (const step of way) ends.set(step, end);
    return end;
  };
  const messages = new Map<string, TalkMessage>();
  const replaced = (id: string) => nowOf(id) !== id;
  for (const item of items) {
    if (item.type || gone.has(item.id) || replaced(item.id)) continue;
    messages.set(item.id, { ...item, ...(item.about ? { about: item.about.map(nowOf) } : {}), reactions: [] });
  }
  for (const before of edits.keys()) {
    const message = messages.get(nowOf(before));
    if (message) (message.was ??= []).push(before);
  }
  for (const item of [...items].sort((a, b) => a.timestamp - b.timestamp)) {
    if (item.type !== 'reaction' || gone.has(item.id)) continue;
    const message = messages.get(nowOf(item.about?.[0] ?? ''));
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
