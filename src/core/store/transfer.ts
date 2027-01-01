import { addGifs, getGifs, gifAddress } from './gifs';
import { getLooks, getTheme, readLooks, setLooks, setTheme, THEMES, type Looks, type Theme } from './theme';
import { getOpenIn, setOpenIn, getWideLayout, setWideLayout, getTwoColumns, setTwoColumns, getWotEnabled, setWotEnabled, getSwitches, readSwitches, setSwitches, type OpenIn, type Switches } from './settings';
import { readRules, type FeedRules } from '../feed/rules';
import { getFeedRules, setFeedRules } from './feedRules';
import { readTranslation, type Translation } from '../translate/languages';
import { getTranslation, setTranslation } from './translation';
import { chooseLevel, getView, LEVELS, type Level } from './level';
import { getSpamFilterEnabled, setSpamFilterEnabled } from './spamFilter';
import { getSavedRelays, saveRelays, type RelayConfig } from './relays';

// What goes into the file is listed here, one by one. Keys, passwords, the wallet link and the sites'
// permissions are left out on purpose, so a new secret can never end up in it by accident.
const LISTS = ['blocks', 'mutes', 'bookmarks', 'pins'] as const;
type ListName = (typeof LISTS)[number];
const MAX_ITEMS = 10000;
const MAX_RELAYS = 50;

export interface SettingsFile {
  app: 'nostru';
  type: 'settings';
  version: 1;
  settings: { theme?: Theme; openIn?: OpenIn; wideLayout?: boolean; twoColumns?: boolean; webOfTrust?: boolean; spamFilter?: boolean; looks?: Partial<Looks>; switches?: Partial<Switches>; feedRules?: Partial<FeedRules>; translation?: Translation; level?: Level };
  gifs?: string[];
  relays: RelayConfig[];
  account?: { pubkey: string; lists: Partial<Record<ListName, string[]>> };
}

async function readList(name: ListName, pubkey: string): Promise<string[]> {
  const key = `${name}:${pubkey}`;
  return ((await chrome.storage.local.get(key))[key] as string[] | undefined) ?? [];
}

export async function exportSettings(pubkey: string | null): Promise<SettingsFile> {
  const lists: Partial<Record<ListName, string[]>> = {};
  if (pubkey) for (const name of LISTS) lists[name] = await readList(name, pubkey);
  return {
    app: 'nostru',
    type: 'settings',
    version: 1,
    settings: {
      theme: await getTheme(),
      openIn: await getOpenIn(),
      wideLayout: await getWideLayout(),
      twoColumns: await getTwoColumns(),
      webOfTrust: await getWotEnabled(),
      spamFilter: await getSpamFilterEnabled(),
      looks: await getLooks(),
      switches: await getSwitches(),
      feedRules: await getFeedRules(),
      translation: await getTranslation(),
      level: (await getView()).level,
    },
    gifs: await getGifs(),
    relays: (await getSavedRelays(pubkey)).map(({ url, read, write }) => ({ url, read, write })),
    ...(pubkey ? { account: { pubkey, lists } } : {}),
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isKey = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const oneOf = <T>(v: unknown, allowed: readonly T[]): T | undefined => allowed.find(a => a === v);

function readRelays(raw: unknown): RelayConfig[] {
  const out = new Map<string, RelayConfig>();
  for (const r of Array.isArray(raw) ? raw : []) {
    if (!isObject(r) || typeof r.url !== 'string' || !/^wss?:\/\//.test(r.url)) continue;
    try { new URL(r.url); } catch { continue; }
    if (out.size < MAX_RELAYS) out.set(r.url, { url: r.url, read: r.read !== false, write: r.write !== false });
  }
  return Array.from(out.values());
}

// A file from somebody else must not uncover sensitive posts
function readFeedRules(raw: Record<string, unknown>): Partial<FeedRules> {
  const { sensitive, ...rest } = readRules(raw);
  return sensitive === 'show' ? rest : { sensitive, ...rest };
}

// Takes only what it knows and drops everything else in the file
export function parseSettingsFile(text: string): SettingsFile {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('This file cannot be read. Choose a file that Nostru exported.'); }
  if (!isObject(raw) || raw.app !== 'nostru' || raw.type !== 'settings') throw new Error('This is not a Nostru settings file.');
  if (raw.version !== 1) throw new Error('This file comes from a newer Nostru. Update Nostru first.');
  const s = isObject(raw.settings) ? raw.settings : {};
  const file: SettingsFile = {
    app: 'nostru',
    type: 'settings',
    version: 1,
    settings: {
      theme: oneOf(s.theme, THEMES),
      openIn: oneOf(s.openIn, ['panel', 'tab'] as const),
      wideLayout: oneOf(s.wideLayout, [true, false]),
      twoColumns: oneOf(s.twoColumns, [true, false]),
      webOfTrust: oneOf(s.webOfTrust, [true, false]),
      spamFilter: oneOf(s.spamFilter, [true, false]),
      looks: readLooks(s.looks),
      switches: readSwitches(s.switches),
      feedRules: isObject(s.feedRules) ? readFeedRules(s.feedRules) : undefined,
      translation: isObject(s.translation) ? readTranslation(s.translation) : undefined,
      level: oneOf(s.level, LEVELS),
    },
    gifs: (Array.isArray(raw.gifs) ? raw.gifs : []).filter((g): g is string => typeof g === 'string' && gifAddress(g) !== null),
    relays: readRelays(raw.relays),
  };
  if (isObject(raw.account) && isKey(raw.account.pubkey)) {
    const given = isObject(raw.account.lists) ? raw.account.lists : {};
    const lists: Partial<Record<ListName, string[]>> = {};
    for (const name of LISTS) {
      const list = given[name];
      if (Array.isArray(list)) lists[name] = Array.from(new Set(list.filter(isKey))).slice(0, MAX_ITEMS);
    }
    file.account = { pubkey: raw.account.pubkey, lists };
  }
  return file;
}

// How many entries the lists would gain. null when they belong to another account.
export async function countNew(file: SettingsFile, pubkey: string | null): Promise<number | null> {
  if (!file.account) return 0;
  if (file.account.pubkey !== pubkey) return null;
  let count = 0;
  for (const name of LISTS) {
    const have = new Set(await readList(name, pubkey));
    count += (file.account.lists[name] ?? []).filter(id => !have.has(id)).length;
  }
  return count;
}

// Switches and relays are replaced. Lists only gain entries, and only in the account they came from.
export async function importSettings(file: SettingsFile, pubkey: string | null): Promise<void> {
  const { theme, openIn, wideLayout, twoColumns, webOfTrust, spamFilter, looks, switches, feedRules, translation, level } = file.settings;
  if (theme !== undefined) await setTheme(theme);
  if (openIn !== undefined) await setOpenIn(openIn);
  if (wideLayout !== undefined) await setWideLayout(wideLayout);
  if (twoColumns !== undefined) await setTwoColumns(twoColumns);
  if (webOfTrust !== undefined) await setWotEnabled(webOfTrust);
  if (spamFilter !== undefined) await setSpamFilterEnabled(spamFilter);
  if (looks && Object.keys(looks).length > 0) await setLooks(looks);
  if (switches) await setSwitches(switches);
  if (translation) await setTranslation(translation);
  if (feedRules) await setFeedRules({ ...feedRules, words: [...(await getFeedRules()).words, ...(feedRules.words ?? [])] });
  if (level && level !== (await getView()).level) await chooseLevel(level);
  if (file.gifs?.length) await addGifs(file.gifs);
  if (file.relays.length > 0) await saveRelays(file.relays, pubkey);
  if (!file.account || file.account.pubkey !== pubkey) return;
  for (const name of LISTS) {
    const have = await readList(name, pubkey);
    const missing = (file.account.lists[name] ?? []).filter(id => !have.includes(id));
    if (missing.length > 0) await chrome.storage.local.set({ [`${name}:${pubkey}`]: [...have, ...missing] });
  }
}
