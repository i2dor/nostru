import { finalizeEvent, generateSecretKey, type EventTemplate, type NostrEvent } from 'nostr-tools';
import { eventCheck } from '../ndk/checked';

const DELIVER_MS = 10_000;
const SLOW_MS = 2000; // once one relay has the event, the others get this much longer before the user can go on

// Private messages use connections of their own. The shared ones sign in with the user's key wherever a relay
// asks, and that would tell the recipient's relay who wrote the message.

// The key to sign in with, or a way to have it signed elsewhere. A signer app answers only when its owner does.
export type SignInKey = Uint8Array | ((event: EventTemplate) => Promise<NostrEvent>);
const PHONE_MS = 60_000;

function signIn(url: string, challenge: string, key: SignInKey, use: (answer: NostrEvent) => void, refused: () => void): void {
  const event = { kind: 22242, content: '', tags: [['relay', url], ['challenge', challenge]], created_at: Math.floor(Date.now() / 1000) };
  if (typeof key === 'function') key(event).then(use).catch(refused);
  else use(finalizeEvent(event, key));
}

export type Answer = 'taken' | 'refused' | 'silent';

export function handOver(url: string, event: NostrEvent, key: SignInKey): Promise<Answer> {
  return new Promise(resolve => {
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      resolve('silent');
      return;
    }
    const finish = (answer: Answer) => {
      clearTimeout(timer);
      resolve(answer);
      try { ws.close(); } catch { /* already closed */ }
    };
    let timer = setTimeout(() => finish('silent'), DELIVER_MS);
    let challenge = '';
    let signInId = '';
    let asked = false;
    const answerChallenge = () => {
      asked = true;
      if (typeof key === 'function') {
        clearTimeout(timer);
        timer = setTimeout(() => finish('silent'), PHONE_MS);
      }
      signIn(url, challenge, key, answer => {
        clearTimeout(timer);
        timer = setTimeout(() => finish('silent'), DELIVER_MS);
        signInId = answer.id;
        ws.send(JSON.stringify(['AUTH', answer]));
      }, () => finish('silent'));
    };
    let refused = false;
    ws.onopen = () => ws.send(JSON.stringify(['EVENT', event]));
    ws.onmessage = message => {
      try {
        const [type, id, ok, reason] = JSON.parse(message.data as string) as [string, string, boolean, string | undefined];
        if (type === 'AUTH') {
          challenge = id;
          if (refused && !asked) answerChallenge();
        } else if (type === 'OK' && signInId && id === signInId) {
          if (ok) ws.send(JSON.stringify(['EVENT', event]));
          else finish('refused');
        } else if (type === 'OK' && id === event.id) {
          if (ok || /^duplicate:/.test(reason ?? '')) finish('taken');
          else if (/^auth-required:/.test(reason ?? '') && !asked) {
            refused = true;
            if (challenge) answerChallenge();
          } else finish('refused');
        }
      } catch { /* ignore malformed */ }
    };
    ws.onerror = () => finish('silent');
    ws.onclose = () => finish('silent');
  });
}

// Gives an event to each of these relays and says how many of them took it. A relay that wants a sign-in gets
// one with `key`, or with a random key when the relay should not learn who is there.
export function deliver(urls: string[], event: NostrEvent, key: SignInKey = generateSecretKey()): Promise<number> {
  return new Promise(resolve => {
    let taken = 0;
    let waiting = urls.length;
    if (waiting === 0) resolve(0);
    for (const url of urls) {
      void handOver(url, event, key).then(answer => {
        const ok = answer === 'taken';
        waiting--;
        if (ok) taken++;
        if (waiting === 0) resolve(taken);
        else if (ok && taken === 1) setTimeout(() => resolve(taken), SLOW_MS);
      });
    }
  });
}

// Nostru asks relays with an empty envelope whether they take messages for the user (check.ts). It is no message.
export const CHECK_MARK = 'relay-check';
export const isRelayCheck = (event: Pick<NostrEvent, 'tags'>) => event.tags.some(t => t[0] === 't' && t[1] === CHECK_MARK);

export interface Listener {
  onEvent: (event: NostrEvent) => void;
  onOpen?: (send: (message: unknown[]) => void) => void;
  onAnswer?: () => void; // the relay said something, whatever it was
  onStored?: () => void; // everything the relay had was handed over
  onGone?: () => void;   // the connection failed or ended
}

// Asks one relay for the encrypted messages of `pubkey`. Good message relays give them only to their owner, so this
// signs in when a key is there. Returns a function that ends it.
export function listenForWraps(url: string, pubkey: string, key: SignInKey | null, since: number | undefined, on: Listener): () => void {
  const isTrue = eventCheck(); // or a spoiled copy from one relay would stand for the real message of another
  return listen(url, { kinds: [1059], '#p': [pubkey], ...(since === undefined ? {} : { since }) }, key, {
    ...on,
    onEvent: event => { if (event.kind === 1059 && event.tags.some(t => t[0] === 'p' && t[1] === pubkey) && !isRelayCheck(event) && isTrue(event)) on.onEvent(event); },
  });
}

// Whoever listens checks that the events are what was asked for
export function listen(url: string, filter: Record<string, unknown>, key: SignInKey | null, on: Listener): () => void {
  let ws: WebSocket;
  try {
    ws = new WebSocket(url);
  } catch {
    on.onGone?.();
    return () => {};
  }
  let over = false;
  let signInId = '';
  let signing = false; // the answer to a sign-in is on its way, so an empty list means nothing yet
  const gone = () => {
    if (over) return;
    over = true;
    on.onGone?.();
  };
  const ask = () => ws.send(JSON.stringify(['REQ', 'dm', filter]));
  ws.onopen = () => {
    if (over) return;
    on.onOpen?.(words => { if (!over && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(words)); });
    ask();
  };
  ws.onmessage = message => {
    if (over) return;
    on.onAnswer?.();
    try {
      const [type, id, body] = JSON.parse(message.data as string) as [string, string, unknown];
      if (type === 'AUTH' && key) {
        signing = true;
        signIn(url, id, key, answer => {
          if (over) return;
          signInId = answer.id;
          ws.send(JSON.stringify(['AUTH', answer]));
        }, () => { signing = false; });
      } else if (type === 'OK' && signInId && id === signInId) {
        signInId = '';
        signing = false;
        if (body) ask();
      } else if (id !== 'dm') {
        return;
      } else if (type === 'EVENT') {
        on.onEvent(body as NostrEvent);
      } else if (type === 'EOSE' && !signing) {
        on.onStored?.();
      }
    } catch { /* ignore malformed */ }
  };
  ws.onerror = gone;
  ws.onclose = gone;
  return () => {
    over = true;
    try { ws.close(); } catch { /* already closed */ }
  };
}
