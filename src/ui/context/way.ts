// What was opened, one from the other, and what is kept open next to it. No React in here.

export interface Entry<S> { id: number; state: S }
export interface Way<S> { opened: Entry<S>[]; kept: Entry<S> | null; next: number }
// Who asks: the list at the left, one of the entries, or the menu
export type From = 'list' | 'menu' | number;

export const START = { opened: [], kept: null, next: 1 };

const last = <S,>(way: Way<S>): Entry<S> | undefined => way.opened[way.opened.length - 1];

// What shows the same as the entry on the screen would only load it again
export function open<S>(way: Way<S>, state: S, from: From, same: (a: S, b: S) => boolean): Way<S> {
  const shown = last(way);
  if ((shown && same(shown.state, state)) || (way.kept && same(way.kept.state, state))) return way;
  const before = from === 'list' ? [] : way.opened;
  return { ...way, opened: [...before, { id: way.next, state }], next: way.next + 1 };
}

export const back = <S,>(way: Way<S>): Way<S> => (way.opened.length > 0 ? { ...way, opened: way.opened.slice(0, -1) } : way);

export const home = <S,>(way: Way<S>): Way<S> => (way.opened.length > 0 ? { ...way, opened: [] } : way);

export function close<S>(way: Way<S>, id: number): Way<S> {
  if (way.kept?.id === id) return { ...way, kept: null };
  return { ...way, opened: way.opened.filter(e => e.id !== id) };
}

// Back to an earlier one
export function goTo<S>(way: Way<S>, id: number): Way<S> {
  const at = way.opened.findIndex(e => e.id === id);
  return at < 0 ? way : { ...way, opened: way.opened.slice(0, at + 1) };
}

// The list comes back next to what is kept
export function keep<S>(way: Way<S>): Way<S> {
  const shown = last(way);
  return shown ? { ...way, opened: [], kept: shown } : way;
}

export function release<S>(way: Way<S>): Way<S> {
  return way.kept ? { ...way, opened: [...way.opened, way.kept], kept: null } : way;
}

// Left: null is the list itself. Right: null is no second column.
export function columns<S>(way: Way<S>, two: boolean): { left: Entry<S> | null; right: Entry<S> | null } {
  const shown = last(way) ?? null;
  if (!two) return { left: shown, right: null };
  return way.kept ? { left: shown, right: way.kept } : { left: null, right: shown };
}

const COLUMN_REM = 22; // about as wide as the side panel
const MENU_REM = 10;

export function fitsTwo(width: number, rem: number, menuBeside: boolean): boolean {
  return width >= (2 * COLUMN_REM + (menuBeside ? MENU_REM : 0)) * rem;
}

export const SIDES_REM = 11; // empty room at both sides of the columns, where the round button to write covers nothing

// Whether the window has that room, and two columns still fit between
export function fitsBeside(width: number, rem: number): boolean {
  return width >= (2 * COLUMN_REM + SIDES_REM) * rem;
}
