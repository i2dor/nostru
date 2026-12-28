const KEY = 'settings';

export type OpenIn = 'panel' | 'tab';

interface AppSettings {
  wideLayout: boolean;
  openIn: OpenIn;
  wotEnabled: boolean;
}

const DEFAULTS: AppSettings = { wideLayout: false, openIn: 'panel', wotEnabled: true };

async function load(): Promise<AppSettings> {
  const result = await chrome.storage.local.get(KEY);
  const { newTabOverride, ...stored } = (result[KEY] ?? {}) as Partial<AppSettings> & { newTabOverride?: boolean };
  // Older versions could take the place of Chrome's new tab. Whoever had that on gets Nostru in a tab.
  return { ...DEFAULTS, ...(newTabOverride ? { openIn: 'tab' as const } : {}), ...stored };
}

async function save(patch: Partial<AppSettings>): Promise<void> {
  const current = await load();
  await chrome.storage.local.set({ [KEY]: { ...current, ...patch } });
}

export async function getWideLayout(): Promise<boolean> {
  return (await load()).wideLayout;
}

export async function setWideLayout(value: boolean): Promise<void> {
  await save({ wideLayout: value });
}

export async function getOpenIn(): Promise<OpenIn> {
  return (await load()).openIn;
}

export async function setOpenIn(value: OpenIn): Promise<void> {
  await save({ openIn: value });
}

export async function getWotEnabled(): Promise<boolean> {
  return (await load()).wotEnabled;
}

export async function setWotEnabled(value: boolean): Promise<void> {
  await save({ wotEnabled: value });
}
