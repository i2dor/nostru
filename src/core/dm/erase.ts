import type { EventTemplate, NostrEvent } from 'nostr-tools';
import { deliver } from './socket';
import type { TalkMessage } from './types';

// The envelopes in which each message came. Only they can be named to a relay, since it does not know what is in them.
const envelopes = new Map<string, Set<string>>();

export function rememberEnvelope(message: string, envelope: string): void {
  const known = envelopes.get(message);
  if (known) known.add(envelope);
  else envelopes.set(message, new Set([envelope]));
}

const AT_ONCE = 300; // ids in one request: relays take no events of any size
const parts = (ids: string[]) => Array.from({ length: Math.ceil(ids.length / AT_ONCE) }, (_, i) => ids.slice(i * AT_ONCE, (i + 1) * AT_ONCE));

// What to ask the relays. An envelope is for the user alone, and NIP-59 lets its receiver have it deleted. Of the old
// kind (NIP-04), only the writer can do that.
export function eraseRequests(messages: Pick<TalkMessage, 'id' | 'from' | 'protocol' | 'reactions' | 'was'>[], me: string, at = Math.floor(Date.now() / 1000)): EventTemplate[] {
  const wraps = messages.flatMap(m => [m.id, ...m.was ?? [], ...m.reactions.map(r => r.id)]).flatMap(id => [...envelopes.get(id) ?? []]);
  const old = messages.filter(m => m.protocol === 'nip04' && m.from === me).map(m => m.id);
  const ask = (ids: string[], kind: string) => parts([...new Set(ids)]).map(some => (
    { kind: 5, content: '', tags: [...some.map(id => ['e', id]), ['k', kind]], created_at: at }));
  return [...ask(wraps, '1059'), ...ask(old, '4')];
}

// false: no relay took one of the requests
export async function askToErase(requests: EventTemplate[], relays: string[], sign: (event: EventTemplate) => Promise<NostrEvent>): Promise<boolean> {
  let all = true;
  for (const request of requests) all = await deliver(relays, await sign(request), sign) > 0 && all;
  return all;
}
