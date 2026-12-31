import { SimplePool, generateSecretKey, getEventHash, getPublicKey, type VerifiedEvent } from 'nostr-tools';
import { BUNKER_REGEX, BunkerSigner, createNostrConnectURI, parseBunkerInput, type BunkerSignerParams } from 'nostr-tools/nip46';
import type { DmSigner } from '../dm/signer';
import type { SignerAction } from '../nip07/policy';
import type { NIP07Method } from '../nip07/types';
import type { RemoteInfo } from '../store/accounts';
import { whileWaiting } from './waiting';

// Signing outside the browser (NIP-46): the account's key stays in a signer app, such as Amber on a phone.
// Nostru holds only a key of its own, made for this connection, which can ask and nothing more.

// The scanned code names these relays, and the two sides meet there
const MEETING_RELAYS = ['wss://relay.nsec.app', 'wss://relay.primal.net', 'wss://relay.damus.io'];
const ANSWER_MS = 90_000;
// What private messages need. The app shows this list, and the user decides there what to allow for good.
const MESSAGE_STEPS = ['nip44_encrypt', 'nip44_decrypt', 'nip04_encrypt', 'nip04_decrypt', 'sign_event:13', 'sign_event:4', 'sign_event:22242'];

type Pool = NonNullable<BunkerSignerParams['pool']>;

// Every question opens its own connection and closes it, so none goes through one that died while the computer slept
const newPool = (): Pool => new SimplePool({ enableReconnect: true, enablePing: true });

export interface RemoteSession {
  pubkey: string; // the account
  clientKey: Uint8Array; // Nostru's side of the connection
  info: RemoteInfo;
}

export interface EventToSign {
  kind: number;
  content: string;
  tags: string[][];
  created_at: number;
}

export async function answer<T>(work: Promise<T>, ms = ANSWER_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('No answer from your signer app. Open it on your phone, then try again.')), ms);
  });
  try {
    return await Promise.race([work, late]);
  } catch (e) {
    if (e instanceof AggregateError) throw new Error('Could not reach your signer app. Check the internet connection.');
    throw e instanceof Error ? e : new Error(`Your signer app answered: ${String(e).slice(0, 200)}`);
  } finally {
    clearTimeout(timer);
  }
}

export interface Invitation {
  uri: string; // for the signer app to scan
  clientKey: Uint8Array;
}

export function newInvitation(): Invitation {
  const clientKey = generateSecretKey();
  const secret = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
  const uri = createNostrConnectURI({ clientPubkey: getPublicKey(clientKey), relays: MEETING_RELAYS, secret, perms: MESSAGE_STEPS, name: 'Nostru', url: 'https://nostru.net' });
  return { uri, clientKey };
}

async function finish(bunker: BunkerSigner, clientKey: Uint8Array): Promise<RemoteSession> {
  // The app may use a separate key for talking, so it is asked which account it signs for
  const pubkey = await answer(bunker.getPublicKey());
  if (!/^[0-9a-f]{64}$/.test(pubkey)) throw new Error('Your signer app gave no account.');
  return { pubkey, clientKey, info: { signer: bunker.bp.pubkey, relays: [...bunker.bp.relays] } };
}

export async function waitForScan({ uri, clientKey }: Invitation, stop: AbortSignal, pool = newPool()): Promise<RemoteSession> {
  const end = () => pool.destroy();
  stop.addEventListener('abort', end);
  try {
    return await finish(await BunkerSigner.fromURI(clientKey, uri, { pool }, stop), clientKey);
  } finally {
    stop.removeEventListener('abort', end);
    end();
  }
}

export async function connectWithLink(link: string, pool?: Pool): Promise<RemoteSession> {
  const text = link.trim();
  const pointer = BUNKER_REGEX.test(text) ? await parseBunkerInput(text) : null;
  if (!pointer) throw new Error('This is not a bunker:// link.');
  pointer.relays = pointer.relays.filter(r => /^wss:\/\//.test(r));
  if (pointer.relays.length === 0) throw new Error('This link names no relay, so the signer app cannot be reached.');
  const clientKey = generateSecretKey();
  return withPool(async p => {
    const bunker = BunkerSigner.fromBunker(clientKey, pointer, { pool: p });
    await answer(bunker.connect());
    return finish(bunker, clientKey);
  }, pool);
}

async function withPool<T>(work: (pool: Pool) => Promise<T>, pool = newPool()): Promise<T> {
  try {
    return await work(pool);
  } finally {
    pool.destroy();
  }
}

// One connection for several questions. Whoever opens it closes it.
export interface RemoteLine {
  pubkey: string; // the account
  // what: for the bubble that sends the user to the phone. null: the screen says it itself.
  ask<T>(what: SignerAction | null, question: (bunker: BunkerSigner) => Promise<T>): Promise<T>;
  close(): void;
}

export function openLine({ pubkey, clientKey, info }: RemoteSession, pool = newPool()): RemoteLine {
  const bunker = BunkerSigner.fromBunker(clientKey, { pubkey: info.signer, relays: [...info.relays], secret: null }, { pool });
  return {
    pubkey,
    ask: (what, question) => (what ? whileWaiting(what, () => answer(question(bunker))) : answer(question(bunker))),
    close: () => { pool.destroy(); },
  };
}

async function onLine<T>(session: RemoteSession, work: (line: RemoteLine) => Promise<T>, pool?: Pool): Promise<T> {
  const line = openLine(session, pool);
  try {
    return await work(line);
  } finally {
    line.close();
  }
}

export function ask<T>(session: RemoteSession, what: SignerAction | null, question: (bunker: BunkerSigner) => Promise<T>, pool?: Pool): Promise<T> {
  return onLine(session, line => line.ask(what, question), pool);
}

export function signRemote(session: RemoteSession, event: EventToSign, pool?: Pool, quiet = false): Promise<VerifiedEvent> {
  return onLine(session, line => signOn(line, event, quiet), pool);
}

// The signer app does each step of a private message, so its key is never here
export function remoteDmSigner(line: RemoteLine): DmSigner {
  return {
    pubkey: line.pubkey,
    sign: event => signOn(line, event),
    encrypt: (to, text, cipher) => line.ask('encrypt', b => (cipher === 'nip04' ? b.nip04Encrypt(to, text) : b.nip44Encrypt(to, text))),
    decrypt: (from, text, cipher) => line.ask('decrypt', b => (cipher === 'nip04' ? b.nip04Decrypt(from, text) : b.nip44Decrypt(from, text))),
  };
}

// Takes the signature only for the very event that was sent, by the right account
async function signOn({ pubkey, ask: askApp }: RemoteLine, event: EventToSign, quiet = false): Promise<VerifiedEvent> {
  const { kind, content, tags, created_at } = event;
  const signed = await askApp(quiet ? null : `sign:${kind}`, b => b.signEvent({ kind, content, tags, created_at }));
  if (signed.pubkey !== pubkey) throw new Error('Your signer app signed with another account.');
  if (signed.id !== getEventHash({ kind, content, tags, created_at, pubkey })) throw new Error('Your signer app changed what it signed.');
  return signed;
}

// An app can name any account, so before Nostru deletes its own copy of a key, the app has to sign with it
export async function proveKey(session: RemoteSession, pubkey: string, pool?: Pool): Promise<void> {
  if (session.pubkey !== pubkey) throw new Error('The signer app connected with another account. Choose the right one there and scan again.');
  const content = 'Nostru checks that this phone has the key of your account. This text is not published.';
  await signRemote(session, { kind: 1, content, tags: [], created_at: Math.floor(Date.now() / 1000) }, pool, true);
}

// What a website may ask, answered by the signer app. It runs in the background, see whileSiteWaits.
export async function executeRemote(method: NIP07Method, params: unknown, session: RemoteSession, pool?: Pool): Promise<unknown> {
  if (method === 'signEvent') {
    const ev = (params as { event?: unknown } | undefined)?.event as Partial<EventToSign> | undefined;
    if (!ev || typeof ev.kind !== 'number' || typeof ev.content !== 'string' || !Array.isArray(ev.tags)) {
      throw new Error('signEvent: event must have numeric kind, string content, and array tags');
    }
    const created_at = typeof ev.created_at === 'number' ? ev.created_at : Math.floor(Date.now() / 1000);
    return signRemote(session, { kind: ev.kind, content: ev.content, tags: ev.tags, created_at }, pool, true);
  }
  const { pubkey, plaintext, ciphertext } = (params ?? {}) as Record<string, string>;
  switch (method) {
    case 'nip04.encrypt': return ask(session, null, b => b.nip04Encrypt(pubkey, plaintext), pool);
    case 'nip04.decrypt': return ask(session, null, b => b.nip04Decrypt(pubkey, ciphertext), pool);
    case 'nip44.encrypt': return ask(session, null, b => b.nip44Encrypt(pubkey, plaintext), pool);
    case 'nip44.decrypt': return ask(session, null, b => b.nip44Decrypt(pubkey, ciphertext), pool);
    default: throw new Error(`Unknown NIP-07 method: ${method}`);
  }
}
