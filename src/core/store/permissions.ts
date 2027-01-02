import { READERS_KEY } from '../keys/session';
import { canRemember, isPlainHttp, type SignerAction } from '../nip07/policy';

export type Decision = 'allow' | 'deny';
export type SitePermissions = Partial<Record<SignerAction, Decision>>;
export type PermissionsMap = Record<string, SitePermissions>;

// Up to 0.0.1 one "Allow" covered every action of a site, for every account. Those entries are not carried over.
const OLD_KEY = 'nip07Permissions';
const keyFor = (pubkey: string) => `nip07Permissions:${pubkey}`;

const DONE_KEY = 'nostru:permissionsLooked'; // once for each start of Chrome: the background starts many times a day

export async function removeOldPermissions(): Promise<void> {
  if ((await chrome.storage.session.get(DONE_KEY))[DONE_KEY]) return;
  await chrome.storage.local.remove(OLD_KEY);
  // A yes that does not count any more goes away too, or an older version would take it up again
  const all = await chrome.storage.local.get(null);
  for (const [key, before] of Object.entries(all)) {
    if (key.startsWith(keyFor('')) && JSON.stringify(withoutTooMuch(before as PermissionsMap)) !== JSON.stringify(before)) await change(key.slice(keyFor('').length), () => {});
  }
  await chrome.storage.session.set({ [DONE_KEY]: true });
}

// A yes that Nostru does not keep. Over http somebody on the same network can stand in for the site. And whoever takes over
// a site later could read every private message, so that yes lasts an hour (see letRead).
const isTooMuch = (origin: string, action: string, decision: Decision | undefined) => decision === 'allow' && (action === 'decrypt' || isPlainHttp(origin) || !canRemember(action as SignerAction));

// Up to 0.1.64 such a yes was kept too. It does not count any more.
function withoutTooMuch(all: PermissionsMap): PermissionsMap {
  return Object.fromEntries(Object.entries(all ?? {}).flatMap(([origin, actions]): [string, SitePermissions][] => {
    const left = Object.entries(actions ?? {}).filter(([action, decision]) => !isTooMuch(origin, action, decision));
    return left.length ? [[origin, Object.fromEntries(left)]] : [];
  }));
}

export async function getAllPermissions(pubkey: string): Promise<PermissionsMap> {
  const key = keyFor(pubkey);
  const data = await chrome.storage.local.get(key);
  return withoutTooMuch((data[key] as PermissionsMap | undefined) ?? {});
}

export async function getDecision(pubkey: string, origin: string, action: SignerAction): Promise<Decision | null> {
  const all = await getAllPermissions(pubkey);
  const decision = all[origin]?.[action] ?? null;
  if (action === 'decrypt' && !decision) return (await readersOf(pubkey))[origin] ? 'allow' : null;
  return decision;
}

// --- reading private messages: for an hour, and only as long as Nostru is open ---

export const READ_MS = 3600_000;
type Readers = Record<string, Record<string, number>>; // account, site, until when

async function allReaders(): Promise<Readers> {
  return ((await chrome.storage.session.get(READERS_KEY))[READERS_KEY] as Readers | undefined) ?? {};
}

// Those whose hour is not over, with its end
export async function readersOf(pubkey: string): Promise<Record<string, number>> {
  return Object.fromEntries(Object.entries((await allReaders())[pubkey] ?? {}).filter(([, until]) => until > Date.now()));
}

async function setReader(pubkey: string, origin: string, until: number | null): Promise<void> {
  const readers = await readersOf(pubkey);
  delete readers[origin];
  await chrome.storage.session.set({ [READERS_KEY]: { ...await allReaders(), [pubkey]: { ...readers, ...(until ? { [origin]: until } : {}) } } });
}

let last: Promise<unknown> = Promise.resolve();

// One change at a time, so that two answers in a row do not lose each other
function change(pubkey: string, edit: (all: PermissionsMap) => void | Promise<void>): Promise<void> {
  const work = last.then(async () => {
    const all = await getAllPermissions(pubkey);
    await edit(all);
    await chrome.storage.local.set({ [keyFor(pubkey)]: all });
  });
  last = work.catch(() => {});
  return work;
}

export function rememberDecision(pubkey: string, origin: string, action: SignerAction, decision: Decision): Promise<void> {
  if (!canRemember(action)) return Promise.resolve();
  if (action === 'decrypt' && decision === 'allow' && !isPlainHttp(origin)) return change(pubkey, () => setReader(pubkey, origin, Date.now() + READ_MS));
  if (isTooMuch(origin, action, decision)) return Promise.resolve();
  return change(pubkey, all => { all[origin] = { ...all[origin], [action]: decision }; });
}

export function forgetDecision(pubkey: string, origin: string, action: SignerAction): Promise<void> {
  return change(pubkey, async all => {
    if (action === 'decrypt') await setReader(pubkey, origin, null);
    if (!all[origin]) return;
    delete all[origin][action];
    if (Object.keys(all[origin]).length === 0) delete all[origin];
  });
}

export function forgetSite(pubkey: string, origin: string): Promise<void> {
  return change(pubkey, async all => { await setReader(pubkey, origin, null); delete all[origin]; });
}
