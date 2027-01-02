export const THEMES = ['system', 'light', 'dark', 'black'] as const;
export type Theme = (typeof THEMES)[number];

export const ACCENTS = { violet: '124 58 237', blue: '37 99 235', teal: '13 148 136', green: '22 163 74', orange: '234 88 12', pink: '219 39 119' } as const;
export type Accent = keyof typeof ACCENTS;

export const TEXT_SIZES = { small: 14, normal: 16, large: 18, larger: 20 } as const; // pixels
export type TextSize = keyof typeof TEXT_SIZES;

export const MENUS = ['top', 'left', 'right'] as const;
export type Menu = (typeof MENUS)[number];

export interface Looks {
  accent: Accent;
  text: TextSize;
  compact: boolean;  // less space between posts, smaller pictures
  discreet: boolean; // messages and amounts are blurred until the mouse is on them
  statuses: boolean; // what the people that the user follows say about themselves, under their names in posts
  menu: Menu;        // where Feed, Notifications, Messages and the rest stand
}

const KEY = 'theme';
const LOOKS_KEY = 'looks';
const PLAIN: Looks = { accent: 'violet', text: 'normal', compact: false, discreet: false, statuses: true, menu: 'top' };

export async function getTheme(): Promise<Theme> {
  const result = await chrome.storage.local.get(KEY);
  return THEMES.find(theme => theme === result[KEY]) ?? 'dark';
}

export async function setTheme(theme: Theme): Promise<void> {
  await chrome.storage.local.set({ [KEY]: theme });
}

// Takes only what it knows, also from a file
export function readLooks(raw: unknown): Partial<Looks> {
  const { accent, text, compact, discreet, statuses, menu } = (raw ?? {}) as Record<string, unknown>;
  return {
    ...(typeof accent === 'string' && Object.hasOwn(ACCENTS, accent) ? { accent: accent as Accent } : {}),
    ...(typeof text === 'string' && Object.hasOwn(TEXT_SIZES, text) ? { text: text as TextSize } : {}),
    ...(typeof compact === 'boolean' ? { compact } : {}),
    ...(typeof discreet === 'boolean' ? { discreet } : {}),
    ...(typeof statuses === 'boolean' ? { statuses } : {}),
    ...(MENUS.some(m => m === menu) ? { menu: menu as Menu } : {}),
  };
}

export async function getLooks(): Promise<Looks> {
  return { ...PLAIN, ...readLooks((await chrome.storage.local.get(LOOKS_KEY))[LOOKS_KEY]) };
}

export async function setLooks(change: Partial<Looks>): Promise<void> {
  await chrome.storage.local.set({ [LOOKS_KEY]: { ...await getLooks(), ...change } });
}

function apply(theme: Theme, looks: Looks, systemDark: boolean): void {
  const page = document.documentElement;
  page.classList.toggle('dark', theme === 'dark' || theme === 'black' || (theme === 'system' && systemDark));
  page.classList.toggle('black', theme === 'black');
  page.classList.toggle('compact', looks.compact);
  page.classList.toggle('discreet', looks.discreet);
  page.style.setProperty('--accent', ACCENTS[looks.accent]);
  page.style.fontSize = `${TEXT_SIZES[looks.text]}px`;
}

// Every open window of Nostru follows the settings, and the computer when it goes from day to night
export function followLooks(): () => void {
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  let over = false;
  const refresh = () => {
    void Promise.all([getTheme(), getLooks()]).then(([theme, looks]) => { if (!over) apply(theme, looks, system.matches); });
  };
  const onStored = (changes: Record<string, chrome.storage.StorageChange>) => { if (KEY in changes || LOOKS_KEY in changes) refresh(); };
  refresh();
  system.addEventListener('change', refresh);
  chrome.storage.local.onChanged.addListener(onStored);
  return () => {
    over = true;
    system.removeEventListener('change', refresh);
    chrome.storage.local.onChanged.removeListener(onStored);
  };
}
