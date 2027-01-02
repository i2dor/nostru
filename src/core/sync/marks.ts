// What several computers know of the same lists: each entry with the time when it was last changed. The later one
// counts, and putting two of them together gives the same whichever comes first, so that all computers end up alike.
export type Mark = [value: unknown, when: number]; // in seconds
export type Marks = Record<string, Mark>;

const text = (value: unknown) => JSON.stringify(value) ?? '';
export const same = (a: unknown, b: unknown) => text(a) === text(b);

const wins = (a: Mark, b: Mark) => a[1] > b[1] || (a[1] === b[1] && text(a[0]) > text(b[0]));

export function join(a: Marks, b: Marks): Marks {
  const all = { ...a };
  for (const [key, mark] of Object.entries(b)) if (!Object.hasOwn(all, key) || wins(mark, all[key])) all[key] = mark;
  return all;
}

// The newest ones that have room. The same choice on every computer.
export function fitting(marks: Marks, room: number, sizeOf = (key: string, [value]: Mark) => key.length + text(value).length + 18): [string, Mark][] {
  const sorted = Object.entries(marks).sort(([a, [, x]], [b, [, y]]) => y - x || (a < b ? -1 : 1));
  const fits: [string, Mark][] = [];
  for (const [key, mark] of sorted) {
    room -= sizeOf(key, mark);
    if (room < 0) break;
    fits.push([key, mark]);
  }
  return fits.sort(([a], [b]) => (a < b ? -1 : 1));
}
