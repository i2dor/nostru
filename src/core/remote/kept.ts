import { SimplePool, getPublicKey, type Event, type Filter } from 'nostr-tools';
import { BunkerSigner, type BunkerSignerParams } from 'nostr-tools/nip46';
import type { RemoteSession } from './signer';

// The connection to the signer app, kept open between two questions: to open one takes longer than the answer itself.
// One that died meanwhile, while the computer slept or the network changed, is replaced, and the question goes out again.

export type Pool = NonNullable<BunkerSignerParams['pool']>;
export const newPool = (): Pool => new SimplePool({ enableReconnect: true, enablePing: true });

const BEAT_MS = 5000;
const SLEPT_MS = 75_000;  // without a beat. In a hidden tab Chrome allows one a minute.
const AGAIN_MS = 30_000;  // between two attempts that nobody asked for
const TAKEN_MS = 2500;    // a relay that lives takes a question sooner
const OLD_MS = 90_000;    // an answer may still come through the connection before
const IDLE_MS = 20_000;   // where nobody holds the line, as in the background

const within = <T>(work: Promise<T>, ms: number): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([work, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('too late')), ms); })]).finally(() => clearTimeout(timer));
};

// Done when one relay took it, or when one that could be reached said nothing about it: the app may have it
async function send(pool: Pool, relays: string[], event: Event): Promise<string> {
  const sent = pool.publish(relays, event).map(async one => {
    const said = await one;
    if (said.startsWith('connection failure')) throw new Error(said);
    return said;
  });
  try {
    return await Promise.any(sent);
  } catch (e) {
    if (e instanceof AggregateError && e.errors.some(one => one instanceof Error && one.message.includes('timed out') && !one.message.startsWith('connection'))) return '';
    throw e;
  }
}

interface Listener { relays: string[]; filter: Filter; params: Parameters<Pool['subscribe']>[2]; close?: () => void }

export function keptPool(make: () => Pool = newPool): Pool {
  let pool = make();
  let most = 0;          // relays that this pool had at once
  let dead = false;
  let beat = Date.now();
  let renewed = Date.now();
  const old = new Map<Pool, ReturnType<typeof setTimeout>>();
  const listeners = new Set<Listener>();

  const connected = () => [...pool.listConnectionStatus().values()].filter(Boolean).length;
  const listen = (to: Listener) => {
    const mine = pool;
    const sub = mine.subscribe(to.relays, { ...to.filter }, { ...to.params, onclose: () => { if (mine === pool) dead = true; } });
    to.close = () => { void sub.close(); };
  };
  const renew = () => {
    const before = pool;
    old.set(before, setTimeout(() => { old.delete(before); before.destroy(); }, OLD_MS));
    pool = make();
    most = 0;
    dead = false;
    renewed = Date.now();
    listeners.forEach(listen);
  };
  const count = () => { most = Math.max(most, connected()); };
  const look = () => {
    const now = Date.now();
    if (now - beat > SLEPT_MS) dead = true;
    beat = now;
    count();
  };
  const timer = setInterval(() => {
    look();
    if ((dead || connected() < most) && Date.now() - renewed > AGAIN_MS) renew();
  }, BEAT_MS);
  const changed = () => { dead = true; renewed = 0; };
  globalThis.addEventListener?.('online', changed);

  return {
    subscribe(relays: string[], filter: Filter, params: Listener['params']) {
      const to: Listener = { relays, filter, params };
      listeners.add(to);
      listen(to);
      return { close: () => { listeners.delete(to); to.close?.(); } };
    },
    publish(relays: string[], event: Event) {
      look();
      if (dead || (most > 0 && connected() === 0)) renew();
      const fresh = most === 0;
      // The same event, which the app answers once
      const work = fresh ? send(pool, relays, event) : within(send(pool, relays, event), TAKEN_MS).catch(() => { renew(); return send(pool, relays, event); });
      return [work.finally(count)];
    },
    destroy() {
      clearInterval(timer);
      globalThis.removeEventListener?.('online', changed);
      listeners.clear();
      for (const [before, waiting] of old) { clearTimeout(waiting); before.destroy(); }
      old.clear();
      const last = pool;
      last.destroy();
    },
  } as unknown as Pool;
}

interface Kept { bunker: BunkerSigner; pool: Pool; users: number; ending: boolean; timer?: ReturnType<typeof setTimeout> }

const lines = new Map<string, Kept>();

export function takeLine({ clientKey, info }: RemoteSession, make?: () => Pool): { bunker: BunkerSigner; leave: (atOnce?: boolean) => void } {
  const key = [getPublicKey(clientKey), info.signer, ...info.relays].join(' ');
  let kept = lines.get(key);
  if (!kept) {
    const pool = keptPool(make);
    kept = { bunker: BunkerSigner.fromBunker(clientKey, { pubkey: info.signer, relays: [...info.relays], secret: null }, { pool }), pool, users: 0, ending: false };
    lines.set(key, kept);
  }
  const line = kept;
  clearTimeout(line.timer);
  line.users++;
  let left = false;
  const end = () => { if (lines.get(key) === line) lines.delete(key); line.pool.destroy(); };
  return {
    bunker: line.bunker,
    leave: (atOnce = false) => {
      if (left) return;
      left = true;
      line.users--;
      if (atOnce) { line.ending = true; if (lines.get(key) === line) lines.delete(key); }
      if (line.users > 0) return;
      if (line.ending) end();
      else line.timer = setTimeout(end, IDLE_MS);
    },
  };
}

// For as long as Nostru is open with such an account
export function holdLine(session: RemoteSession): () => void {
  const { leave } = takeLine(session);
  return () => leave(true);
}
