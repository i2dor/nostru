import { finalizeEvent, generateSecretKey, type NostrEvent } from 'nostr-tools';

const DELIVER_MS = 10_000;
const SLOW_MS = 2000; // once one relay has the event, the others get this much longer before the user can go on

// Private messages use connections of their own. The shared ones sign in with the user's key wherever a relay
// asks, and that would tell the recipient's relay who wrote the message.

function signIn(url: string, challenge: string, key: Uint8Array): NostrEvent {
  return finalizeEvent({
    kind: 22242,
    content: '',
    tags: [['relay', url], ['challenge', challenge]],
    created_at: Math.floor(Date.now() / 1000),
  }, key);
}

function handOver(url: string, event: NostrEvent, key: Uint8Array): Promise<boolean> {
  return new Promise(resolve => {
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      resolve(false);
      return;
    }
    const finish = (taken: boolean) => {
      clearTimeout(timer);
      resolve(taken);
      try { ws.close(); } catch { /* already closed */ }
    };
    const timer = setTimeout(() => finish(false), DELIVER_MS);
    let challenge = '';
    let signInId = '';
    const answerChallenge = () => {
      const answer = signIn(url, challenge, key);
      signInId = answer.id;
      ws.send(JSON.stringify(['AUTH', answer]));
    };
    let refused = false;
    ws.onopen = () => ws.send(JSON.stringify(['EVENT', event]));
    ws.onmessage = message => {
      try {
        const [type, id, ok, reason] = JSON.parse(message.data as string) as [string, string, boolean, string | undefined];
        if (type === 'AUTH') {
          challenge = id;
          if (refused && !signInId) answerChallenge();
        } else if (type === 'OK' && id === signInId) {
          if (ok) ws.send(JSON.stringify(['EVENT', event]));
          else finish(false);
        } else if (type === 'OK' && id === event.id) {
          if (ok || /^duplicate:/.test(reason ?? '')) finish(true);
          else if (/^auth-required:/.test(reason ?? '') && !signInId) {
            refused = true;
            if (challenge) answerChallenge();
          } else finish(false);
        }
      } catch { /* ignore malformed */ }
    };
    ws.onerror = () => finish(false);
    ws.onclose = () => finish(false);
  });
}

// Gives an event to each of these relays and says how many of them took it. A relay that wants a sign-in gets
// one with `key`, or with a random key when the relay should not learn who is there.
export function deliver(urls: string[], event: NostrEvent, key: Uint8Array = generateSecretKey()): Promise<number> {
  return new Promise(resolve => {
    let taken = 0;
    let waiting = urls.length;
    if (waiting === 0) resolve(0);
    for (const url of urls) {
      void handOver(url, event, key).then(ok => {
        waiting--;
        if (ok) taken++;
        if (waiting === 0) resolve(taken);
        else if (ok && taken === 1) setTimeout(() => resolve(taken), SLOW_MS);
      });
    }
  });
}

interface Listener {
  onEvent: (event: NostrEvent) => void;
  onStored?: () => void; // everything the relay had was handed over
  onGone?: () => void;   // the connection failed or ended
}

// Asks one relay for the encrypted messages of `pubkey`. Good message relays give them only to their owner, so this
// signs in when a key is there. Returns a function that ends it.
export function listenForWraps(url: string, pubkey: string, key: Uint8Array | null, since: number | undefined, on: Listener): () => void {
  return listen(url, { kinds: [1059], '#p': [pubkey], ...(since === undefined ? {} : { since }) }, key, {
    ...on,
    onEvent: event => { if (event.kind === 1059 && event.tags.some(t => t[0] === 'p' && t[1] === pubkey)) on.onEvent(event); },
  });
}

// Whoever listens checks that the events are what was asked for
export function listen(url: string, filter: Record<string, unknown>, key: Uint8Array | null, on: Listener): () => void {
  let ws: WebSocket;
  try {
    ws = new WebSocket(url);
  } catch {
    on.onGone?.();
    return () => {};
  }
  let over = false;
  let signInId = '';
  const gone = () => {
    if (over) return;
    over = true;
    on.onGone?.();
  };
  const ask = () => ws.send(JSON.stringify(['REQ', 'dm', filter]));
  ws.onopen = () => { if (!over) ask(); };
  ws.onmessage = message => {
    if (over) return;
    try {
      const [type, id, body] = JSON.parse(message.data as string) as [string, string, unknown];
      if (type === 'AUTH' && key) {
        const answer = signIn(url, id, key);
        signInId = answer.id;
        ws.send(JSON.stringify(['AUTH', answer]));
      } else if (type === 'OK' && id === signInId) {
        signInId = '';
        if (body) ask();
      } else if (id !== 'dm') {
        return;
      } else if (type === 'EVENT') {
        on.onEvent(body as NostrEvent);
      } else if (type === 'EOSE' && !signInId) {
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
