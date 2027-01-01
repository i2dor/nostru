const KEY = 'settings';

export type OpenIn = 'panel' | 'tab';
export type LockAfter = 5 | 15 | 60 | 0; // minutes without use, 0 is never

interface AppSettings {
  wideLayout: boolean;
  twoColumns: boolean; // in a tab, what is opened stands next to the list
  openIn: OpenIn;
  wotEnabled: boolean;
  sitesOn: boolean; // web pages may ask Nostru to sign in and to sign
  lockAfter: LockAfter;
  rightClick: boolean; // an entry in Chrome's right-click menu that starts a post
  showAlt: boolean; // the description of a picture also stands in the post; the last choice counts
  clipSource: boolean; // such a post names the page; the last choice counts
  pageComments: boolean; // what people say about the web page that is open
  pagesOffered: boolean; // the card about them was answered with Not now
  markPages: boolean; // highlights colored on the page without a click
  clipMark: boolean; // marked words go out as a highlight
  nameApp: boolean; // posts say that they were written in Nostru
  notifyNumber: boolean; // how much is new, on the Nostru icon
  notifyPopups: boolean; // Chrome also says it on the screen
  showMovedPayments: boolean; // the payment search lists those already moved too, which takes longer
}

const DEFAULTS: AppSettings = { wideLayout: false, twoColumns: true, openIn: 'panel', wotEnabled: true, sitesOn: false, lockAfter: 15, rightClick: true, clipSource: true, showAlt: true, pageComments: false, pagesOffered: false, markPages: false, clipMark: false, nameApp: true, notifyNumber: true, notifyPopups: true, showMovedPayments: false };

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

export async function getTwoColumns(): Promise<boolean> {
  return (await load()).twoColumns;
}

export async function setTwoColumns(value: boolean): Promise<void> {
  await save({ twoColumns: value });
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

export async function getSitesOn(): Promise<boolean> {
  return (await load()).sitesOn === true;
}

export async function setSitesOn(value: boolean): Promise<void> {
  await save({ sitesOn: value });
}

export async function getRightClick(): Promise<boolean> {
  return (await load()).rightClick !== false;
}

export async function setRightClick(value: boolean): Promise<void> {
  await save({ rightClick: value });
}

export async function getPageComments(): Promise<boolean> {
  return (await load()).pageComments === true;
}

export async function setPageComments(value: boolean): Promise<void> {
  await save({ pageComments: value });
}

export async function getPagesOffered(): Promise<boolean> {
  return (await load()).pagesOffered === true;
}

export async function setPagesOffered(value: boolean): Promise<void> {
  await save({ pagesOffered: value });
}

export async function getShowAlt(): Promise<boolean> {
  return (await load()).showAlt !== false;
}

export async function setShowAlt(value: boolean): Promise<void> {
  await save({ showAlt: value });
}

export async function getNameApp(): Promise<boolean> {
  return (await load()).nameApp;
}

export async function setNameApp(value: boolean): Promise<void> {
  await save({ nameApp: value });
}

export async function getMarkPages(): Promise<boolean> {
  return (await load()).markPages === true;
}

export async function setMarkPages(value: boolean): Promise<void> {
  await save({ markPages: value });
}

export async function getClipMark(): Promise<boolean> {
  return (await load()).clipMark === true;
}

export async function setClipMark(value: boolean): Promise<void> {
  await save({ clipMark: value });
}

export async function getClipSource(): Promise<boolean> {
  return (await load()).clipSource !== false;
}

export async function setClipSource(value: boolean): Promise<void> {
  await save({ clipSource: value });
}

export async function getNotifyNumber(): Promise<boolean> {
  return (await load()).notifyNumber !== false;
}

export async function setNotifyNumber(value: boolean): Promise<void> {
  await save({ notifyNumber: value });
}

export async function getNotifyPopups(): Promise<boolean> {
  return (await load()).notifyPopups !== false;
}

export async function setNotifyPopups(value: boolean): Promise<void> {
  await save({ notifyPopups: value });
}

export async function getShowMovedPayments(): Promise<boolean> {
  return (await load()).showMovedPayments === true;
}

export async function setShowMovedPayments(value: boolean): Promise<void> {
  await save({ showMovedPayments: value });
}

export async function getLockAfter(): Promise<LockAfter> {
  const { lockAfter } = await load();
  return ([5, 15, 60, 0] as const).find(m => m === lockAfter) ?? DEFAULTS.lockAfter;
}

export async function setLockAfter(value: LockAfter): Promise<void> {
  await save({ lockAfter: value });
}

// The switches that move to another computer with the settings file. What sites may do and when Nostru locks itself
// are left out on purpose: a file from somebody else must not loosen them.
const MOVABLE = ['rightClick', 'showAlt', 'clipSource', 'pageComments', 'markPages', 'clipMark', 'nameApp', 'notifyNumber', 'notifyPopups', 'showMovedPayments'] as const;
export type Switches = Pick<AppSettings, (typeof MOVABLE)[number]>;

export function readSwitches(raw: unknown): Partial<Switches> {
  const given = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(MOVABLE.filter(name => typeof given[name] === 'boolean').map(name => [name, given[name]]));
}

export async function getSwitches(): Promise<Partial<Switches>> {
  return readSwitches(await load());
}

export async function setSwitches(switches: Partial<Switches>): Promise<void> {
  if (Object.keys(switches).length > 0) await save(readSwitches(switches));
}
