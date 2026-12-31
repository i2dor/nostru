import { finalizeEvent, getPublicKey, nip44, verifyEvent, type NostrEvent } from 'nostr-tools';
import type { Post } from '../events/publish';

// How a viewer and the person who is live find each other (WebRTC). Relays pass these events on and do not keep them.
// Both write under keys made for this one live, and encrypt (NIP-44): a call tells the internet address of who makes it.
export const SIGNAL_KIND: number = 25050;
const FRESH = 300;          // seconds
const LONGEST = 40_000;     // characters of a call

const now = () => Math.floor(Date.now() / 1000);

export function sealSignal(key: Uint8Array, to: string, body: unknown): NostrEvent {
  const content = nip44.encrypt(JSON.stringify(body), nip44.getConversationKey(key, to));
  return finalizeEvent({ kind: SIGNAL_KIND, content, tags: [['p', to]], created_at: now() }, key);
}

function open(event: NostrEvent, key: Uint8Array): Record<string, unknown> | null {
  try {
    const body: unknown = JSON.parse(nip44.decrypt(event.content, nip44.getConversationKey(key, event.pubkey)));
    return typeof body === 'object' && body !== null ? body as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export const isCall = (sdp: unknown): sdp is string => typeof sdp === 'string' && sdp.startsWith('v=0') && sdp.length <= LONGEST;

// One picture, one sound, one line for messages. Every other line would cost the host one more picture to send.
export const isOneCall = (sdp: string): boolean => {
  const lines = sdp.match(/^m=\w+/gm) ?? [];
  return lines.length <= 3 && new Set(lines).size === lines.length;
};

// What the viewer signs with the key of their account: that whoever writes under `reply` in this room is them
export const pass = (address: string, room: string, reply: string): Post =>
  ({ kind: SIGNAL_KIND, content: '', tags: [['a', address], ['p', room], ['reply', reply]] });

export interface Join { who: string; reply: string; offer: string }

export const sealJoin = (key: Uint8Array, room: string, offer: string, signedPass: NostrEvent): NostrEvent =>
  sealSignal(key, room, { offer, pass: signedPass });

// Who wants to watch. null: it is not for this live, or it does not prove who asks.
export function readJoin(event: NostrEvent, key: Uint8Array, address: string): Join | null {
  const body = open(event, key);
  const signed = body?.pass as NostrEvent | undefined;
  if (!body || !isCall(body.offer) || !Array.isArray(signed?.tags) || signed.kind !== SIGNAL_KIND) return null;
  const says = (name: string) => signed.tags.find(t => Array.isArray(t) && t[0] === name)?.[1];
  if (says('a') !== address || says('p') !== getPublicKey(key) || says('reply') !== event.pubkey) return null;
  if (Math.abs(signed.created_at - now()) > FRESH) return null;
  try {
    // Only these fields: an event that says it was checked before is checked all the same
    const { id, pubkey, created_at, kind, tags, content, sig } = signed;
    return verifyEvent({ id, pubkey, created_at, kind, tags, content, sig }) ? { who: pubkey, reply: event.pubkey, offer: body.offer } : null;
  } catch {
    return null;
  }
}

export type Refusal = 'circle' | 'full' | 'declined' | 'over';
export type Answer = { answer: string } | { no: Refusal } | { wait: true }; // 'wait': the host decides about this one
const REFUSALS: unknown[] = ['circle', 'full', 'declined', 'over'];

export function readAnswer(event: NostrEvent, key: Uint8Array, room: string): Answer | null {
  if (event.pubkey !== room) return null;
  const body = open(event, key);
  if (isCall(body?.answer)) return { answer: body.answer };
  if (body?.wait === true) return { wait: true };
  return REFUSALS.includes(body?.no) ? { no: body!.no as Refusal } : null;
}
