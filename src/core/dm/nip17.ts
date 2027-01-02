import { finalizeEvent, generateSecretKey, getEventHash, nip44, verifyEvent, type NostrEvent } from 'nostr-tools';
import { deliver } from './socket';
import type { DmSigner } from './signer';
import { fileTags, readFile } from './files';
import { expiryIn, expiryTags, outsideTags } from './expiry';
import { readGroupTags } from './groups';
import type { DecryptedMessage, SentFile } from './types';

export const MAX_SUBJECT = 60;

// What goes out: words or a file, maybe as an answer; an emoji on a message; or taking back what one sent before
export type Outgoing =
  | { content: string; answerTo?: string; subject?: string; edits?: string; expires?: number; signs?: string[][] } // edits: the message that it replaces; signs: tags that only Nostru reads, see groups.ts
  | { file: SentFile; answerTo?: string; subject?: string; expires?: number; signs?: string[][] }
  | { reaction: string; to: Pick<DecryptedMessage, 'id' | 'from' | 'protocol' | 'file' | 'expires'> }
  | { takeBack: string[] };

const EDITED_TAG = 'edited'; // other apps see only that one message was taken back and another one came, with the same date

// A message before it goes into its envelopes. It has no signature, so nobody can prove who wrote it.
export interface Rumor { id: string; pubkey: string; kind: number; content: string; tags: string[][]; created_at: number }

function draftOf(out: Outgoing, people: string[]): Pick<Rumor, 'kind' | 'content' | 'tags'> {
  const p = people.map(person => ['p', person]);
  if ('reaction' in out) {
    const kind = out.to.protocol === 'nip04' ? '4' : out.to.file ? '15' : '14';
    return { kind: 7, content: out.reaction, tags: [['e', out.to.id], ...p.filter(t => t[1] !== out.to.from), ['p', out.to.from], ['k', kind], ...expiryTags(out.to.expires)] };
  }
  if ('takeBack' in out) return { kind: 5, content: '', tags: [...out.takeBack.map(id => ['e', id]), ...p] };
  const tags = [...p, ...(out.answerTo ? [['e', out.answerTo]] : []), ...(out.subject ? [['subject', out.subject]] : []), ...('edits' in out && out.edits ? [[EDITED_TAG, out.edits]] : []), ...expiryTags(out.expires), ...out.signs ?? []];
  return 'file' in out ? { kind: 15, content: out.file.urls[0], tags: [...tags, ...fileTags(out.file)] } : { kind: 14, content: out.content, tags };
}

// `at`: when it was first written, for a note that is written again
export function writeRumor(out: Outgoing, people: string[], me: string, at = Math.floor(Date.now() / 1000)): Rumor {
  const rumor = { ...draftOf(out, people), pubkey: me, created_at: at };
  return { ...rumor, id: getEventHash(rumor) };
}

// Where the sender's own copy is: on the relays where they receive messages, on their other ones, or nowhere
export type OwnCopy = 'kept' | 'elsewhere' | 'lost';

export interface SentMessage {
  message: DecryptedMessage;
  missed: string[];    // the people who did not get it
  copyId: string;      // the event that holds the sender's own copy
  copy: OwnCopy;
}

const TWO_DAYS = 2 * 24 * 60 * 60;
// Up to two days back, so that nobody sees when a message was written
const falseDate = () => Math.floor(Date.now() / 1000 - Math.random() * TWO_DAYS);

// The outer envelope, under a key that was made for it alone
function wrapFor(pubkey: string, seal: NostrEvent, expires: number | undefined): NostrEvent {
  const key = generateSecretKey();
  const content = nip44.encrypt(JSON.stringify(seal), nip44.getConversationKey(key, pubkey));
  return finalizeEvent({ kind: 1059, content, tags: [['p', pubkey], ...outsideTags(expires)], created_at: falseDate() }, key);
}

// One copy for each person, and only to the relays that this person chose for messages (kind 10050); the sender's own
// copy only to the sender's relays: `myOther` when those for messages refuse it. Nothing here signs in to the relays of the others with the sender's key.
export async function sendNip17(signer: DmSigner, rumor: Rumor, to: { pubkey: string; relays: string[] }[], myRelays: string[], myOther: string[] = []): Promise<SentMessage> {
  const text = JSON.stringify(rumor);
  const expires = expiryIn(rumor.tags);
  const others = to.filter(({ pubkey }) => pubkey !== signer.pubkey);
  // Side by side, so that a signer app gets all copies at once
  const [forMe, ...forThem] = await Promise.all([signer.pubkey, ...others.map(o => o.pubkey)].map(async pubkey => {
    const seal = await signer.sign({ kind: 13, content: await signer.encrypt(pubkey, text, 'nip44'), tags: outsideTags(expires), created_at: falseDate() });
    return wrapFor(pubkey, seal, expires);
  }));

  const took = await Promise.all(others.map(({ relays }, i) => deliver(relays, forThem[i])));
  const missed = others.filter((_, i) => took[i] === 0).map(o => o.pubkey);
  if (others.length > 0 && missed.length === others.length) {
    throw new Error('None of their message relays took it. Nothing was sent. Try again in a moment.');
  }
  const kept = await deliver(myRelays, forMe, signer.sign) > 0;
  if (others.length === 0 && !kept) throw new Error('None of your message relays took it. In Messages, press Check them, or try again in a moment.');
  const copy = kept ? 'kept' : myOther.length > 0 && await deliver(myOther, forMe, signer.sign) > 0 ? 'elsewhere' : 'lost';
  return { message: messageOf(rumor, rumor.id, signer.pubkey), missed, copyId: forMe.id, copy };
}

// What the outer envelope holds: the inner one, signed by the person who wrote the message. null: not a message.
export function readSeal(text: string): NostrEvent | null {
  try {
    const seal = JSON.parse(text) as NostrEvent;
    return seal.kind === 13 && verifyEvent(seal) ? seal : null;
  } catch {
    return null;
  }
}

function messageOf(rumor: Omit<Rumor, 'id'>, id: string, me: string, expires = expiryIn(rumor.tags)): DecryptedMessage {
  const others = new Set([rumor.pubkey, ...rumor.tags.filter(t => t[0] === 'p').map(t => t[1])].filter(p => p !== me && /^[0-9a-f]{64}$/.test(p)));
  const named = rumor.tags.filter(t => t[0] === 'e' && t[1] && t[3] !== 'mention').map(t => t[1]);
  const about = rumor.kind === 5 ? named : named.slice(-1); // the last one is the nearest
  const subject = rumor.tags.find(t => t[0] === 'subject')?.[1]?.trim().slice(0, MAX_SUBJECT);
  const edited = rumor.kind === 14 ? rumor.tags.find(t => t[0] === EDITED_TAG && /^[0-9a-f]{64}$/.test(t[1] ?? ''))?.[1] : undefined;
  const file = rumor.kind === 15 ? readFile(rumor) : null;
  return {
    id,
    from: rumor.pubkey,
    people: others.size ? [...others].sort() : [me],
    content: rumor.kind !== 15 ? rumor.content : file ? '' : 'Sent a file that Nostru cannot open.',
    timestamp: rumor.created_at,
    protocol: 'nip17',
    ...(subject ? { subject } : {}),
    ...(file ? { file } : {}),
    ...(edited ? { edited } : {}),
    ...(expires !== undefined ? { expires } : {}),
    ...(rumor.kind === 7 ? { type: 'reaction' as const } : rumor.kind === 5 ? { type: 'deletion' as const } : {}),
    ...(about.length > 0 ? { about } : {}),
    ...(rumor.kind === 14 || rumor.kind === 15 ? readGroupTags(rumor.tags) : {}),
  };
}

// What the inner envelope holds: the message itself. `wrap`: the outer one, when it can say that the message goes away.
export function readRumor(text: string, seal: NostrEvent, myPubkey: string, wrap?: NostrEvent): DecryptedMessage | null {
  try {
    const rumor = JSON.parse(text) as NostrEvent;

    // Whoever signed the envelope must be the one who wrote the message
    if (rumor.pubkey !== seal.pubkey) return null;

    // A missing id is calculated; a present but wrong one is rejected
    const rumorId = getEventHash(rumor);
    if (rumor.id && rumor.id !== rumorId) return null;

    // Messages (kind 14), files (15), reactions (7) and what someone takes back (5)
    if (![14, 15, 7, 5].includes(rumor.kind)) return null;
    return messageOf(rumor, rumorId, myPubkey, expiryIn(rumor.tags, seal.tags ?? [], wrap?.tags ?? []));
  } catch {
    return null;
  }
}

export async function decryptNip17GiftWrap(wrap: NostrEvent, signer: DmSigner): Promise<DecryptedMessage | null> {
  try {
    const seal = readSeal(await signer.decrypt(wrap.pubkey, wrap.content, 'nip44'));
    return seal && readRumor(await signer.decrypt(seal.pubkey, seal.content, 'nip44'), seal, signer.pubkey, wrap);
  } catch {
    return null;
  }
}
