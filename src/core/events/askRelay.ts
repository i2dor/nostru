import { verifyEvent, type NostrEvent } from 'nostr-tools';

export interface Question { kinds: number[]; authors: string[] }

// Asks one relay on a connection of its own. The shared connections can be down, or full of other requests that
// the relay limits, and a relay that says nothing there may still answer here. Returns a function that ends it.
export function askRelay(url: string, question: Question, onEvent: (event: NostrEvent) => void, onAnswered: () => void): () => void {
  let ws: WebSocket;
  try {
    ws = new WebSocket(url);
  } catch {
    return () => {}; // not a valid address
  }
  const id = `ask${Math.random().toString(36).slice(2, 10)}`;
  let over = false;
  ws.onopen = () => { if (!over) ws.send(JSON.stringify(['REQ', id, question])); };
  ws.onmessage = message => {
    if (over) return;
    try {
      const [type, subId, event] = JSON.parse(message.data as string) as [string, string, NostrEvent];
      if (subId !== id) return;
      const asked = type === 'EVENT' && question.kinds.includes(event.kind) && question.authors.includes(event.pubkey);
      if (asked && verifyEvent(event)) onEvent(event);
      // a refusal (CLOSED) is not an answer: the relay may hold what we look for
      if (type === 'EOSE') onAnswered();
    } catch { /* ignore malformed */ }
  };
  return () => {
    over = true;
    try { ws.close(); } catch { /* already closed */ }
  };
}
