// Short, for lists: how long ago, and after a week the day, with the year when it is not this one
export function relativeTime(ts: number, now = Date.now()): string {
  const diff = Math.floor(now / 1000) - ts;
  if (diff < 60) return `${Math.max(0, diff)}s`; // clocks differ a little
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d`;
  const date = new Date(ts * 1000);
  const year = date.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' as const };
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...year });
}

// A post that is dated later than now would stay above all others. Clocks differ by some minutes.
const CLOCKS_DIFFER = 15 * 60;
export const isAhead = (ts: number | undefined, now = Date.now()) => (ts ?? 0) > now / 1000 + CLOCKS_DIFFER;

// The hour alone, from milliseconds
export const clockTime = (ms: number): string => new Date(ms).toLocaleTimeString(undefined, { timeStyle: 'short' });

// The day and the hour, in the reader's own time zone and way of writing them
export function exactTime(ts: number): string {
  return new Date(ts * 1000).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
}
