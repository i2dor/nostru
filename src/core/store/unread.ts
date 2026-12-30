import { signOf } from '../notify/news';

// What came in for an account since the user last looked, for the numbers on the icon and on the tabs
const MAX = 100;

export interface Unread {
  notes: { id: string; sign: ReturnType<typeof signOf> }[]; // answers, mentions, reactions, reposts and zaps
  messages: number;
}

export const unreadKey = (pubkey: string) => `notif_unread:${pubkey}`;

export async function getUnread(pubkey: string): Promise<Unread> {
  const k = unreadKey(pubkey);
  const { notes = [], messages = 0 } = ((await chrome.storage.local.get(k))[k] ?? {}) as Partial<Unread>;
  return { notes, messages };
}

export async function addUnread(pubkey: string, posts: { id: string; kind: number }[], messages: number): Promise<void> {
  const before = await getUnread(pubkey);
  const known = new Set(before.notes.map(note => note.id));
  const fresh = posts.filter(({ id }) => !known.has(id) && known.add(id)).map(({ id, kind }) => ({ id, sign: signOf(kind) }));
  const notes = [...before.notes, ...fresh].slice(-MAX);
  if (fresh.length === 0 && messages === 0) return;
  await chrome.storage.local.set({ [unreadKey(pubkey)]: { notes, messages: before.messages + messages } });
}

export async function clearUnread(pubkey: string, what: keyof Unread): Promise<void> {
  const before = await getUnread(pubkey);
  await chrome.storage.local.set({ [unreadKey(pubkey)]: { ...before, ...(what === 'notes' ? { notes: [] } : { messages: 0 }) } });
}

export const countText = (count: number) => (count === 0 ? '' : count > 99 ? '99+' : String(count));
