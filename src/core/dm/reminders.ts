import type { Reaction } from './types';

// A reminder is a reaction on the note, with the time in it, so that it is there on every computer
const CLOCK = '⏰';

export const reminderAt = (at: number) => `${CLOCK}${at}`;

export interface Reminder { at: number; ids: string[] } // ids: all reactions of this kind, to take back together

// The one that was set last counts
export function reminderIn(reactions: Reaction[]): Reminder | null {
  const found = reactions.flatMap(({ emoji, id }) => {
    const at = /^⏰(\d{9,11})$/.exec(emoji)?.[1];
    return at ? { at: Number(at), id } : [];
  });
  return found.length ? { at: found.at(-1)!.at, ids: found.map(r => r.id) } : null;
}

const seconds = (date: Date) => Math.floor(date.getTime() / 1000);

// What most people mean, in the time zone of the user
export function reminderChoices(now = new Date()): { name: string; at: number }[] {
  const day = (days: number, hour: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour);
  const evening = day(0, 19);
  const toMonday = (8 - now.getDay()) % 7 || 7;
  return [
    { name: 'In an hour', at: seconds(now) + 3600 },
    ...(evening.getTime() - now.getTime() > 90 * 60_000 ? [{ name: 'This evening', at: seconds(evening) }] : []),
    { name: 'Tomorrow morning', at: seconds(day(1, 9)) },
    { name: 'Next Monday', at: seconds(day(toMonday, 9)) },
  ];
}

// For the field with a date and a time, which knows no time zones
export function forField(at: number): string {
  const date = new Date(at * 1000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function fromField(value: string, now = Date.now()): number | null {
  const at = Math.floor(new Date(value).getTime() / 1000);
  return Number.isFinite(at) && at * 1000 > now ? at : null;
}
