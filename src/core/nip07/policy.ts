import type { NIP07Method, RequestPreview } from './types';

// What a site may be allowed to do, one by one. Signing is split by event kind.
export type SignerAction = 'identity' | 'encrypt' | 'decrypt' | `sign:${number}`;

// One of these can replace a list, delete posts, redirect payments or open an account elsewhere, so no site gets a
// standing permission for it: profile (holds the Lightning address), follows, deletion, vanish,
// sign-in to a website, payment address, files on a server, an order to a wallet, a word to a signer app. The same for every list that a new one replaces whole.
const ALWAYS_ASK = new Set([0, 3, 5, 62, 23194, 24133, 24242, 27235, 30352]);
const alwaysAsks = (kind: number) => ALWAYS_ASK.has(kind) || (kind >= 10000 && kind < 20000);

const SIGN_LABEL: Record<number, string> = {
  0: 'Change your profile',
  1: 'Publish a post',
  3: 'Change who you follow',
  4: 'Send a private message (NIP-04)',
  5: 'Delete your posts',
  6: 'Repost a post',
  7: 'React to a post',
  8: 'Give a badge',
  13: 'Send a private message',
  16: 'Repost',
  20: 'Publish a picture',
  21: 'Publish a video',
  22: 'Publish a short video',
  62: 'Ask relays to erase your account',
  1018: 'Vote in a poll',
  1068: 'Publish a poll',
  1111: 'Publish a comment',
  1222: 'Publish a voice post',
  1244: 'Publish a spoken comment',
  1311: 'Write in a live chat',
  1984: 'Report a user or a post',
  9733: 'Sign a private zap',
  9734: 'Request a zap',
  9802: 'Publish a highlight',
  10000: 'Change your mute list',
  10001: 'Change your pinned posts',
  10008: 'Change the badges that you wear',
  10002: 'Change your relay list',
  10003: 'Change your bookmarks',
  10019: 'Change where your nutzaps go',
  10050: 'Change your message relays',
  10133: 'Change where people can pay you',
  10063: 'Change your picture servers',
  17375: 'Change your ecash wallet',
  22242: 'Sign in to a relay',
  23194: 'Ask a wallet for something, such as a payment',
  24133: 'Talk to a signer app',
  24242: 'Upload or delete files on a picture server',
  25050: 'Watch a live',
  27235: 'Sign in to a website',
  30023: 'Publish an article',
  30315: 'Change your status',
  30311: 'Announce or change a live',
  34235: 'Publish a video',
  34236: 'Publish a short video',
  30352: 'Change your payment address',
  39701: 'Publish a web bookmark',
};

export function actionFor(method: NIP07Method, params: unknown): SignerAction {
  switch (method) {
    case 'getPublicKey':
    case 'getRelays':
      return 'identity';
    case 'nip04.encrypt':
    case 'nip44.encrypt':
      return 'encrypt';
    case 'nip04.decrypt':
    case 'nip44.decrypt':
      return 'decrypt';
    case 'signEvent': {
      const kind = (params as { event?: { kind?: unknown } } | undefined)?.event?.kind;
      if (typeof kind !== 'number' || !Number.isInteger(kind) || kind < 0 || kind > 65535) {
        throw new Error('signEvent: invalid event kind');
      }
      // Nostru's own word about new versions: no website gets a signature for it
      const tags = (params as { event?: { tags?: unknown } }).event?.tags;
      if (kind === 30078 && Array.isArray(tags) && tags.some(t => Array.isArray(t) && t[0] === 'd' && String(t[1]).startsWith('nostru:'))) {
        throw new Error('signEvent: only Nostru itself signs this');
      }
      return `sign:${kind}`;
    }
    default:
      throw new Error('Unknown NIP-07 method');
  }
}

export function canRemember(action: SignerAction): boolean {
  return !action.startsWith('sign:') || !alwaysAsks(Number(action.slice(5)));
}

export function actionLabel(action: SignerAction): string {
  if (action === 'identity') return 'See your public key and relay list';
  if (action === 'encrypt') return 'Encrypt private messages';
  if (action === 'decrypt') return 'Read your private messages';
  const kind = Number(action.slice(5));
  return SIGN_LABEL[kind] ?? `Sign an event of kind ${kind}`;
}

const MAX_PREVIEW = 20_000;
const MAX_TAGS = 2000; // the window shows the first ones, and all of them on a click
const MAX_TAGS_TEXT = 300_000;
const MAX_TAG = 300;
const ODD_DATE = 15 * 60; // seconds ago; an older date is worth a word
const AHEAD = 60;         // seconds from now: clocks differ a little

// Signs that cannot be seen, or that turn the text around, would let it read otherwise than it is
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;
const seen = (text: string) => text.replace(/\r\n?/g, '\n').replace(HIDDEN, '\u25a1');

const PROFILE: [string, string][] = [['lud16', 'Zaps go to'], ['lud06', 'Zaps go to'], ['name', 'Name'], ['display_name', 'Shown name'], ['nip05', 'Address'], ['website', 'Website'], ['picture', 'Picture']];

// A new profile replaces the old one whole, and holds the address that gets the money
function profileFacts(text: string): [string, string][] {
  try {
    const said = JSON.parse(text) as Record<string, unknown>;
    if (typeof said !== 'object' || said === null || Array.isArray(said)) throw new Error('no profile');
    const facts = PROFILE.flatMap(([name, label]): [string, string][] => (said[name] ? [[label, seen(String(said[name])).slice(0, MAX_TAG)]] : []));
    return said.lud16 || said.lud06 ? facts : [['Zaps go to', 'nobody: it has no Lightning address'], ...facts];
  } catch {
    return [['Careful', 'this is not a profile that apps can read']];
  }
}

const tagText = (tag: unknown) => {
  const text = seen(Array.isArray(tag) ? tag.map(String).join(' ') : String(tag)).replace(/\s+/g, ' ');
  return text.length > MAX_TAG ? `${text.slice(0, MAX_TAG)}... (cut)` : text;
};

// As many as fit, whole
function tagsPreview(tags: unknown[]): string[] {
  let room = MAX_TAGS_TEXT;
  const texts: string[] = [];
  for (const tag of tags.slice(0, MAX_TAGS)) {
    const text = tagText(tag);
    room -= text.length;
    if (room < 0) break;
    texts.push(text);
  }
  return texts;
}

// How much one yes deletes
function deletionFacts(tags: unknown[]): [string, string][] {
  const gone = tags.filter(t => Array.isArray(t) && (t[0] === 'e' || t[0] === 'a')).length;
  return [['Deletes', gone === 1 ? '1 post' : `${gone.toLocaleString()} posts`]];
}

const followFacts = (tags: unknown[]): [string, string][] => [['Then you follow', `${tags.filter(t => Array.isArray(t) && t[0] === 'p').length.toLocaleString()} people`]];

const textPreview = (text: string): RequestPreview => ({ content: seen(text.slice(0, MAX_PREVIEW)), cut: text.length > MAX_PREVIEW, letters: text.length });

export function previewFor(method: NIP07Method, params: unknown): RequestPreview {
  const p = (params ?? {}) as { event?: { kind?: unknown; content?: unknown; tags?: unknown; created_at?: unknown }; pubkey?: unknown; plaintext?: unknown };
  if (method === 'signEvent') {
    const text = typeof p.event?.content === 'string' ? p.event.content : '';
    const tags: unknown[] = Array.isArray(p.event?.tags) ? p.event.tags : [];
    const at = p.event?.created_at;
    const shown = tagsPreview(tags);
    return {
      ...(typeof at === 'number' && (at - Date.now() / 1000 > AHEAD || Date.now() / 1000 - at > ODD_DATE) ? { at } : {}),
      ...(p.event?.kind === 0 ? { facts: profileFacts(text) } : {}),
      ...(p.event?.kind === 3 ? { facts: followFacts(tags) } : {}),
      ...(p.event?.kind === 5 ? { facts: deletionFacts(tags) } : {}),
      ...textPreview(text),
      tags: shown,
      moreTags: tags.length - shown.length,
    };
  }
  return {
    ...(typeof p.pubkey === 'string' && /^[0-9a-f]{64}$/i.test(p.pubkey) ? { peer: p.pubkey.toLowerCase() } : {}),
    ...(method.endsWith('.encrypt') && typeof p.plaintext === 'string' ? textPreview(p.plaintext) : {}),
  };
}

// The browser's own word for who is asking. Files, sandboxed frames and other extensions get nothing.
export function siteOrigin(origin: string | undefined): string | null {
  if (!origin) return null;
  try {
    const url = new URL(origin);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
}

// On plain http someone on the same network can change the page. This computer itself is fine.
export function isPlainHttp(origin: string): boolean {
  const url = new URL(origin);
  return url.protocol === 'http:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1';
}
