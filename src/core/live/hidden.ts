// The chat of a live lies on public relays, where nobody can delete what others wrote. The host can hide it from everyone in the live.
export interface Hidden { messages: string[]; people: string[] }

export const NOTHING_HIDDEN: Hidden = { messages: [], people: [] };
const MOST = 300;

const keys = (list: unknown): string[] | null =>
  (Array.isArray(list) ? Array.from(new Set(list.filter((k): k is string => typeof k === 'string' && /^[0-9a-f]{64}$/.test(k)))).slice(-MOST) : null);

export function readHidden(said: unknown): Hidden | null {
  if (typeof said !== 'object' || said === null) return null;
  const { messages, people } = said as Record<string, unknown>;
  const [m, p] = [keys(messages), keys(people)];
  return m && p ? { messages: m, people: p } : null;
}

export const hides = (hidden: Hidden, message: { id: string; pubkey: string }): boolean =>
  hidden.messages.includes(message.id) || hidden.people.includes(message.pubkey);
