// How much of Nostru stands in sight. A level hides nothing for good: what is not in the menu is under More,
// and Search finds it. Everything here stays on this computer.
export const LEVELS = ['simple', 'standard', 'genius'] as const;
export type Level = (typeof LEVELS)[number];

export const LEVEL_NAMES: Record<Level, string> = { simple: 'Simple', standard: 'Standard', genius: 'Nostr genius' };

// In the order of the menu
export const PLACES = ['feed', 'notifications', 'messages', 'notes', 'pages', 'search', 'wallet', 'live', 'saved', 'drafts'] as const;
export type Place = (typeof PLACES)[number];

const FROM: Record<Place, Level> = {
  feed: 'simple', notifications: 'simple', messages: 'simple', search: 'simple',
  live: 'standard', notes: 'standard', pages: 'standard', wallet: 'standard', saved: 'genius', drafts: 'genius',
};
// Which stay when there is not enough room for all
const FIRST_IN: Place[] = ['feed', 'notifications', 'messages', 'search', 'notes', 'pages', 'wallet', 'live', 'saved', 'drafts'];

export const NEWS_ID = '0.1.32';
export const NEW_PLACES: Place[] = ['live', 'notes']; // with a dot until they are opened

const FIRST_ASK: Record<Exclude<Level, 'genius'>, number> = { simple: 5, standard: 20 }; // days with Nostru
const ASK_AGAIN = 15;
const NO_MORE = 2;

export interface View {
  level: Level;
  kept: Place[];     // the user wants them in the menu at every level
  days: number;      // on how many days Nostru was used at this level
  lastDay: string;
  asked: number;     // how often the user did not want the next level
  askedAt: number;   // on which of those days
  cameFrom?: Level;  // trying the next level, with the way back still offered
  news: { id: string; closed: boolean; opened: Place[] };
}

const KEY = 'view';
const isLevel = (v: unknown): v is Level => LEVELS.some(l => l === v);
const places = (v: unknown): Place[] => (Array.isArray(v) ? PLACES.filter(p => v.includes(p)) : []);
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

// Whoever had Nostru before there were levels goes on seeing everything
export function readView(raw: unknown): View {
  const v = (raw ?? {}) as Record<string, unknown>;
  const news = (v.news ?? {}) as Record<string, unknown>;
  const current = news.id === NEWS_ID;
  return {
    level: isLevel(v.level) ? v.level : 'genius',
    kept: places(v.kept),
    days: count(v.days),
    lastDay: typeof v.lastDay === 'string' ? v.lastDay : '',
    asked: count(v.asked),
    askedAt: count(v.askedAt),
    ...(isLevel(v.cameFrom) ? { cameFrom: v.cameFrom } : {}),
    news: { id: NEWS_ID, closed: current && news.closed === true, opened: current ? places(news.opened) : [] },
  };
}

export async function getView(): Promise<View> {
  return readView((await chrome.storage.local.get(KEY))[KEY]);
}

let line: Promise<unknown> = Promise.resolve(); // one change after the other, so that none is lost
function change(what: (view: View) => View): Promise<void> {
  const done = line.then(async () => {
    const before = await getView();
    const after = what(before);
    if (after !== before) await chrome.storage.local.set({ [KEY]: after });
  });
  line = done.catch(() => { /* the next one may work */ });
  return done;
}

const rank = (level: Level) => LEVELS.indexOf(level);
export const atLeast = (level: Level, wanted: Level): boolean => rank(level) >= rank(wanted);
export const isInLevel = (place: Place, level: Level): boolean => atLeast(level, FROM[place]);

// What stands in the menu, and what is left for More
export function menuOf(view: Pick<View, 'level' | 'kept'>, room: number): { menu: Place[]; more: Place[] } {
  const wanted = FIRST_IN.filter(p => isInLevel(p, view.level) || view.kept.includes(p)).slice(0, room);
  return { menu: PLACES.filter(p => wanted.includes(p)), more: PLACES.filter(p => !wanted.includes(p)) };
}

// A new installation starts with little, and has no news to read
export const startSimple = () => change(view => ({ ...view, level: 'simple', news: { id: NEWS_ID, closed: true, opened: [...NEW_PLACES] } }));

// Whoever goes back by hand knows what they want, and is not asked again
export const chooseLevel = (level: Level) => change(({ cameFrom: _, ...view }) =>
  ({ ...view, level, days: 0, asked: rank(level) < rank(view.level) ? NO_MORE : 0, askedAt: 0 }));

export const keepInMenu = (place: Place, on: boolean) => change(view =>
  ({ ...view, kept: on ? PLACES.filter(p => p === place || view.kept.includes(p)) : view.kept.filter(p => p !== place) }));

export const countDay = (day: string) => change(view => (view.lastDay === day ? view : { ...view, lastDay: day, days: view.days + 1 }));

export const today = (now = new Date()) => `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;

// The next level, when it is time to offer it
export function invitation(view: View): Level | null {
  if (view.level === 'genius' || view.cameFrom) return null;
  const due = view.asked === 0 ? FIRST_ASK[view.level] : view.asked < NO_MORE ? view.askedAt + ASK_AGAIN : Infinity;
  return view.days >= due ? LEVELS[rank(view.level) + 1] : null;
}

export const tryNext = () => change(view =>
  (view.level === 'genius' ? view : { ...view, level: LEVELS[rank(view.level) + 1], cameFrom: view.level, days: 0, asked: 0, askedAt: 0 }));
export const notNow = () => change(view => ({ ...view, asked: view.asked + 1, askedAt: view.days }));
export const stayHere = () => change(({ cameFrom: _, ...view }) => view);
export const wayBack = () => change(({ cameFrom, ...view }) => (cameFrom ? { ...view, level: cameFrom, days: 0, asked: NO_MORE, askedAt: 0 } : view));

export const closeNews = () => change(view => ({ ...view, news: { ...view.news, closed: true } }));
export const opened = (place: Place) => change(view =>
  (!NEW_PLACES.includes(place) || view.news.opened.includes(place) ? view : { ...view, news: { ...view.news, opened: [...view.news.opened, place] } }));
export const isNews = (view: View, place: Place): boolean => NEW_PLACES.includes(place) && !view.news.opened.includes(place);

export function onView(tell: (view: View) => void): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>) => { if (KEY in changes) tell(readView(changes[KEY].newValue)); };
  chrome.storage.local.onChanged.addListener(listener);
  return () => chrome.storage.local.onChanged.removeListener(listener);
}
