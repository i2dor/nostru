// A saved list that many cards look at: blocked and muted people, bookmarks, pins. It is read once for all of them.
interface Shared { set: ReadonlySet<string>; tells: Set<() => void>; stop: () => void }

const NOBODY: ReadonlySet<string> = new Set();
const open = new Map<string, Shared>();

export const sharedSet = (key: string): ReadonlySet<string> => open.get(key)?.set ?? NOBODY;

function start(key: string, load: () => Promise<string[]>): Shared {
  const shared: Shared = { set: NOBODY, tells: new Set(), stop: () => chrome.storage.local.onChanged.removeListener(listener) };
  let changed = false;
  const put = (list: string[]) => {
    shared.set = new Set(list);
    for (const tell of [...shared.tells]) tell();
  };
  const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
    if (!(key in changes)) return;
    changed = true;
    put((changes[key].newValue as string[] | undefined) ?? []);
  };
  chrome.storage.local.onChanged.addListener(listener);
  load().then(list => { if (!changed) put(list); }).catch(() => { /* empty until the next change */ });
  return shared;
}

// key: also the place in the storage, and it names the account
export function watchSet(key: string, load: () => Promise<string[]>, tell: () => void): () => void {
  const shared = open.get(key) ?? start(key, load);
  open.set(key, shared);
  shared.tells.add(tell);
  return () => {
    shared.tells.delete(tell);
    if (shared.tells.size > 0 || open.get(key) !== shared) return;
    shared.stop();
    open.delete(key);
  };
}
