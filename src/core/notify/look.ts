// While Nostru is open it hears at once what comes in. The background counts it, so it is asked to look then, and
// not only at its own hour. Many at once are one look.
export const LOOK = 'look-for-news';
const FIRST_MS = 1500;
const GAP_MS = 15_000;

let timer: ReturnType<typeof setTimeout> | undefined;
let last = 0;

export function lookForNews(): void {
  timer ??= setTimeout(() => {
    timer = undefined;
    last = Date.now();
    chrome.runtime.sendMessage({ type: LOOK }).catch(() => { /* the background looks by itself every few minutes */ });
  }, Math.max(FIRST_MS, last + GAP_MS - Date.now()));
}

// One look at a time. Whoever asks during one gets another one after it.
export function oneAtATime(look: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null;
  let again = false;
  const start = (): Promise<void> => {
    if (running) { again = true; return running; }
    running = look().finally(() => {
      running = null;
      if (again) { again = false; start().catch(() => { /* tried again at the next alarm */ }); }
    });
    return running;
  };
  return start;
}
