// A short talk with one relay, away from the shared connections, so that neither waits for the other

export const newId = () => `n${Math.random().toString(36).slice(2, 10)}`;

// Sends these messages to one relay on a connection of its own. `onEnd` comes once: when `onMessage` says so, or the relay is gone or slow.
export function talk(
  url: string, messages: unknown[][], waitMs: number,
  onMessage: (type: string, id: string, what: unknown) => boolean, onEnd: (answered: boolean) => void,
): () => void {
  let over = false;
  let ws: WebSocket | undefined;
  const stop = () => {
    over = true;
    clearTimeout(timer);
    try { ws?.close(); } catch { /* already closed */ }
  };
  const end = (answered: boolean) => {
    if (over) return;
    stop();
    onEnd(answered);
  };
  const timer = setTimeout(() => end(false), waitMs);
  try {
    ws = new WebSocket(url);
    const socket = ws;
    socket.onopen = () => { if (!over) for (const one of messages) socket.send(JSON.stringify(one)); };
    socket.onmessage = message => {
      if (over) return;
      let done = false;
      try {
        const [type, id, what] = JSON.parse(message.data as string) as [string, string, unknown];
        done = onMessage(type, id, what);
      } catch { /* ignore malformed */ }
      if (done) end(true);
    };
    socket.onclose = () => end(false);
    socket.onerror = () => end(false);
  } catch {
    setTimeout(() => end(false), 0); // not a valid address
  }
  return stop;
}
