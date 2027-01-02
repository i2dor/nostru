import type NDK from '@nostr-dev-kit/ndk';
import { getEventHash, verifyEvent, type NostrEvent } from 'nostr-tools';

const KEPT = 5000;

type Dispatch = (event: unknown, relay: unknown, own?: boolean) => void;

// An event as it has to be: every tag made of words, and none empty, a real date
export function isWellFormed(event: unknown): event is NostrEvent {
  const e = event as Partial<NostrEvent> | null;
  return typeof e === 'object' && e !== null
    && typeof e.id === 'string' && typeof e.sig === 'string' && typeof e.pubkey === 'string' && /^[0-9a-f]{64}$/.test(e.pubkey)
    && Number.isSafeInteger(e.kind) && Number.isSafeInteger(e.created_at) && typeof e.content === 'string'
    && Array.isArray(e.tags) && e.tags.every(tag => Array.isArray(tag) && tag.length > 0 && tag.every(word => typeof word === 'string'));
}

// The number of an event is the hash of all that it says, so it is worked out each time. The signature is checked once.
export function eventCheck(): (event: unknown) => boolean {
  const signed = new Map<string, string>();
  return event => {
    if (!isWellFormed(event)) return false;
    const { id, sig, pubkey, kind, created_at, tags, content } = event;
    const plain = { id, sig, pubkey, kind, created_at, tags, content };
    try {
      if (getEventHash(plain) !== id) return false;
      if (signed.get(id) === sig) return true;
      if (!verifyEvent(plain)) return false;
    } catch {
      return false;
    }
    signed.set(id, sig);
    if (signed.size > KEPT) signed.delete(signed.keys().next().value!);
    return true;
  };
}

// Everything that a relay sends goes through here before NDK hands it to anyone. What is not whole and signed is dropped.
export function checkAll(ndk: NDK): NDK {
  const door = ndk.subManager as unknown as { dispatchEvent: Dispatch };
  const pass = door.dispatchEvent.bind(door);
  const isTrue = eventCheck();
  door.dispatchEvent = (event, relay, own) => { if (own || isTrue(event)) pass(event, relay, own); };
  return ndk;
}
