import { canRemember, type SignerAction } from '../nip07/policy';

export type Decision = 'allow' | 'deny';
export type SitePermissions = Partial<Record<SignerAction, Decision>>;
export type PermissionsMap = Record<string, SitePermissions>;

// Up to 0.0.1 one "Allow" covered every action of a site, for every account. Those entries are not carried over.
const OLD_KEY = 'nip07Permissions';
const keyFor = (pubkey: string) => `nip07Permissions:${pubkey}`;

export async function removeOldPermissions(): Promise<void> {
  await chrome.storage.local.remove(OLD_KEY);
}

export async function getAllPermissions(pubkey: string): Promise<PermissionsMap> {
  const key = keyFor(pubkey);
  const data = await chrome.storage.local.get(key);
  return (data[key] as PermissionsMap | undefined) ?? {};
}

export async function getDecision(pubkey: string, origin: string, action: SignerAction): Promise<Decision | null> {
  const all = await getAllPermissions(pubkey);
  return all[origin]?.[action] ?? null;
}

let last: Promise<unknown> = Promise.resolve();

// One change at a time, so that two answers in a row do not lose each other
function change(pubkey: string, edit: (all: PermissionsMap) => void): Promise<void> {
  const work = last.then(async () => {
    const all = await getAllPermissions(pubkey);
    edit(all);
    await chrome.storage.local.set({ [keyFor(pubkey)]: all });
  });
  last = work.catch(() => {});
  return work;
}

export function rememberDecision(pubkey: string, origin: string, action: SignerAction, decision: Decision): Promise<void> {
  if (!canRemember(action)) return Promise.resolve();
  return change(pubkey, all => { all[origin] = { ...all[origin], [action]: decision }; });
}

export function forgetDecision(pubkey: string, origin: string, action: SignerAction): Promise<void> {
  return change(pubkey, all => {
    if (!all[origin]) return;
    delete all[origin][action];
    if (Object.keys(all[origin]).length === 0) delete all[origin];
  });
}

export function forgetSite(pubkey: string, origin: string): Promise<void> {
  return change(pubkey, all => { delete all[origin]; });
}
