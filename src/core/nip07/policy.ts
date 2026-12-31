import type { NIP07Method, RequestPreview } from './types';

// What a site may be allowed to do, one by one. Signing is split by event kind.
export type SignerAction = 'identity' | 'encrypt' | 'decrypt' | `sign:${number}`;

// One of these can replace a list, delete posts, redirect payments or open an account elsewhere, so no site gets a
// standing permission for it: profile (holds the Lightning address), follows, deletion, vanish,
// sign-in to a website, payment address, files on a server. The same for every list that a new one replaces whole.
const ALWAYS_ASK = new Set([0, 3, 5, 62, 24242, 27235, 30352]);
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
  1311: 'Write in a live chat',
  1984: 'Report a user or a post',
  9734: 'Request a zap',
  9802: 'Publish a highlight',
  10000: 'Change your mute list',
  10001: 'Change your pinned posts',
  10008: 'Change the badges that you wear',
  10002: 'Change your relay list',
  10003: 'Change your bookmarks',
  10019: 'Change where your nutzaps go',
  10050: 'Change your message relays',
  10063: 'Change your picture servers',
  17375: 'Change your ecash wallet',
  22242: 'Sign in to a relay',
  24242: 'Upload or delete files on a picture server',
  25050: 'Watch a live',
  27235: 'Sign in to a website',
  30023: 'Publish an article',
  30311: 'Announce or change a live',
  34235: 'Publish a video',
  34236: 'Publish a short video',
  30352: 'Change your payment address',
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

const MAX_PREVIEW = 1000;
const MAX_TAGS = 8;
const ODD_DATE = 15 * 60; // seconds from now; a date further away is worth a word

export function previewFor(method: NIP07Method, params: unknown): RequestPreview {
  const p = (params ?? {}) as { event?: { content?: unknown; tags?: unknown; created_at?: unknown }; pubkey?: unknown };
  if (method === 'signEvent') {
    const text = typeof p.event?.content === 'string' ? p.event.content : '';
    const tags: unknown[] = Array.isArray(p.event?.tags) ? p.event.tags : [];
    const at = p.event?.created_at;
    return {
      ...(typeof at === 'number' && Math.abs(at - Date.now() / 1000) > ODD_DATE ? { at } : {}),
      content: text.slice(0, MAX_PREVIEW),
      cut: text.length > MAX_PREVIEW,
      tags: tags.slice(0, MAX_TAGS).map(t => (Array.isArray(t) ? t.join(' ') : String(t)).slice(0, 200)),
      moreTags: Math.max(0, tags.length - MAX_TAGS),
    };
  }
  return typeof p.pubkey === 'string' && /^[0-9a-f]{64}$/i.test(p.pubkey) ? { peer: p.pubkey.toLowerCase() } : {};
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
