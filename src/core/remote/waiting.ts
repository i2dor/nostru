import type { SignerAction } from '../nip07/policy';

// What Nostru asked the signer app and has no answer to yet, so that the user learns that the phone needs them
export interface Waiting {
  id: string;
  action: SignerAction;
  site?: string;      // a website asked, through Nostru
  stop?: () => void;  // only where this page itself asked
}

let own: Waiting[] = [];
let answered: string | null = null; // the last question that got its answer
const watchers = new Set<() => void>();

function set(next: Waiting[]): void {
  own = next;
  for (const tell of watchers) tell();
}

export const waitingNow = (): Waiting[] => own;
export const lastAnswered = (): string | null => answered;

export function watchWaiting(tell: () => void): () => void {
  watchers.add(tell);
  return () => { watchers.delete(tell); };
}

export async function whileWaiting<T>(action: SignerAction, work: () => Promise<T>): Promise<T> {
  const id = crypto.randomUUID();
  const stopped = new Promise<never>((_, reject) => {
    set([...own, { id, action, stop: () => reject(new Error('You stopped waiting for your phone.')) }]);
  });
  try {
    const result = await Promise.race([work(), stopped]);
    answered = id;
    return result;
  } finally {
    set(own.filter(w => w.id !== id));
  }
}

// Websites are answered in the background, which no page sees. It leaves a note for the pages of Nostru.
const KEY = 'nostru:phoneAsked'; // in the session storage, which is memory only
const OLD_MS = 95_000;           // longer than Nostru waits for an answer. The background may have stopped before it took the note away.

type Notes = Record<string, { action: SignerAction; site: string; at: number }>;

let turn: Promise<unknown> = Promise.resolve();
function change(edit: (notes: Notes) => void): Promise<void> {
  const work = turn.then(async () => {
    const all = ((await chrome.storage.session.get(KEY))[KEY] ?? {}) as Notes;
    const notes = Object.fromEntries(Object.entries(all).filter(([, { at }]) => Date.now() - at < OLD_MS));
    edit(notes);
    await chrome.storage.session.set({ [KEY]: notes });
  });
  turn = work.catch(() => { /* the bubble is only a help */ });
  return turn as Promise<void>;
}

export async function whileSiteWaits<T>(site: string, action: SignerAction, work: () => Promise<T>): Promise<T> {
  const id = crypto.randomUUID();
  void change(notes => { notes[id] = { action, site, at: Date.now() }; });
  try {
    return await work();
  } finally {
    void change(notes => { delete notes[id]; });
  }
}

const read = (notes: unknown): Waiting[] => Object.entries((notes ?? {}) as Notes)
  .filter(([, { at }]) => Date.now() - at < OLD_MS)
  .map(([id, { action, site }]) => ({ id, action, site }));

export function watchSites(tell: (waiting: Waiting[]) => void): () => void {
  void chrome.storage.session.get(KEY).then(found => tell(read(found[KEY])));
  const changed = (changes: Record<string, chrome.storage.StorageChange>) => { if (changes[KEY]) tell(read(changes[KEY].newValue)); };
  chrome.storage.session.onChanged.addListener(changed);
  return () => chrome.storage.session.onChanged.removeListener(changed);
}
