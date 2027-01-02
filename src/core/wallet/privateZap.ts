import { bech32, base64 } from '@scure/base';
import { finalizeEvent, generateSecretKey, getPublicKey, nip04, type NostrEvent } from 'nostr-tools';

// A zap of which only whoever gets it learns from whom it is. A key made for this one zap signs the request that everyone
// sees. Inside its anon tag goes the sender's own request (kind 9733), encrypted for the other person with NIP-04 and
// written as pzap1..._iv1..., the way Damus and Amethyst do it. NIP-57 itself knows only zaps without a name.

export const PRIVATE_ZAP_KIND = 9733;
const LONGEST = 20_000;
const NAMED = ['p', 'e', 'a']; // what a zap is for
const OPEN = ['relays', 'amount', 'lnurl', 'k', ...NAMED]; // all that everyone may see of it

type Request = { pubkey: string; tags: string[][] };
export interface Sender { by: string; words: string }

const fromBase64 = (text: string): string[] => text.split('?iv=');
const written = (prefix: string, text: string) => bech32.encode(prefix, bech32.toWords(base64.decode(text)), false);
const read = (prefix: string, text: string) => {
  const found = bech32.decode(text as `${string}1${string}`, false);
  if (found.prefix !== prefix) throw new Error('something else');
  return base64.encode(bech32.fromWords(found.words));
};

// Whether the request hides who sent it
export const isHidden = (request: { tags: string[][] }): boolean => request.tags.some(t => t[0] === 'anon');

// What is inside, as NIP-04 writes it. null when nobody can know who sent it.
export function sealedIn(request: { tags: string[][] }): string | null {
  const sealed = request.tags.find(t => t[0] === 'anon')?.[1] ?? '';
  if (!sealed || sealed.length > LONGEST) return null;
  try {
    const [text, iv, more] = sealed.split('_');
    return more === undefined ? `${read('pzap', text)}?iv=${read('iv', iv)}` : null;
  } catch {
    return null;
  }
}

// The sender, from the text inside. Only their own signed request counts, and only when it is for this same zap: otherwise
// somebody could put the request of another person into a zap of their own.
export function senderIn(text: string, request: Request, isSigned: (event: NostrEvent) => boolean): Sender | null {
  try {
    const own = JSON.parse(text) as NostrEvent;
    const named = (tags: string[][]) => JSON.stringify(NAMED.map(name => tags.filter(t => t[0] === name).map(t => t[1]).sort()));
    if (own.kind !== PRIVATE_ZAP_KIND || !Array.isArray(own.tags) || named(own.tags) !== named(request.tags) || !isSigned(own)) return null;
    // Whoever got it could put it into a larger zap of their own
    const amount = (tags: string[][]) => tags.find(t => t[0] === 'amount')?.[1];
    if (amount(own.tags) !== undefined && amount(own.tags) !== amount(request.tags)) return null;
    return { by: own.pubkey, words: String(own.content).trim() };
  } catch {
    return null;
  }
}

const sentNow = new Map<string, string>(); // the key of each private zap sent from here, and by whom, until Nostru is closed
export const isOwnHidden = (pubkey: string, who: string): boolean => sentNow.get(pubkey) === who;

// own: the sender's request, signed by them
export function hideSender(own: NostrEvent, to: string): NostrEvent {
  const key = generateSecretKey();
  const [text, iv] = fromBase64(nip04.encrypt(key, to, JSON.stringify(own)));
  sentNow.set(getPublicKey(key), own.pubkey);
  return finalizeEvent({
    kind: 9734,
    content: '',
    created_at: own.created_at,
    tags: [...own.tags.filter(t => OPEN.includes(t[0])), ['anon', `${written('pzap', text)}_${written('iv', iv)}`]],
  }, key);
}
