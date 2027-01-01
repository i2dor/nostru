import type { Listener } from '../dm/socket';

// A line to one relay that stays open, so that news come at once and not at the next look. `listen` of socket.ts opens it.
export type Line = (on: Listener) => () => void;

const BEAT_MS = 20_000; // Chrome puts the background to sleep after 30 seconds without a message
const RETRY_MS = [3000, 15_000, 60_000];
const ALIVE = ['REQ', 'alive', { ids: ['0'.repeat(64)], limit: 1 }]; // nobody has such an event, so the answer is short

export function stayOnLine(lines: Line[]): { wake: () => void; stop: () => void } {
  interface State { hangUp: () => void; send?: (message: unknown[]) => void; asked: boolean; tries: number; retry?: ReturnType<typeof setTimeout> }
  const states: State[] = lines.map(() => ({ hangUp: () => {}, asked: false, tries: 0 }));

  const call = (i: number) => {
    const state = states[i];
    clearTimeout(state.retry);
    state.retry = undefined;
    state.asked = false;
    state.hangUp = lines[i]({
      onEvent: () => {},
      onOpen: send => { state.send = send; },
      onAnswer: () => { state.asked = false; state.tries = 0; },
      onGone: () => gone(i),
    });
  };
  const gone = (i: number) => {
    const state = states[i];
    state.send = undefined;
    state.retry = setTimeout(() => call(i), RETRY_MS[Math.min(state.tries++, RETRY_MS.length - 1)]);
  };

  // One relay after the other is asked for a sign of life. That also shows which line is dead without having said so.
  let turn = 0;
  const beat = setInterval(() => {
    for (let n = 0; n < states.length; n++) {
      const i = turn++ % states.length;
      const state = states[i];
      if (!state.send) continue;
      if (state.asked) {
        state.hangUp();
        gone(i);
        continue;
      }
      state.asked = true;
      state.send(ALIVE);
      return;
    }
  }, BEAT_MS);

  states.forEach((_, i) => call(i));
  return {
    wake: () => states.forEach((state, i) => { if (state.retry) { state.tries = 0; call(i); } }),
    stop: () => {
      clearInterval(beat);
      for (const state of states) { clearTimeout(state.retry); state.retry = undefined; state.hangUp(); }
    },
  };
}

// Hands over together what comes within a moment: several relays give the same thing at the same time
export function together<T>(use: (all: T[]) => void, ms = 300): (one: T) => void {
  let waiting: T[] = [];
  return one => {
    waiting.push(one);
    if (waiting.length > 1) return;
    setTimeout(() => { const all = waiting; waiting = []; use(all); }, ms);
  };
}
