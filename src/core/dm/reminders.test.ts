import { describe, expect, it } from 'vitest';
import { forField, fromField, reminderAt, reminderChoices, reminderIn } from './reminders';

const said = (emoji: string, id: string) => ({ emoji, id, from: 'me' });

describe('reminders', () => {
  it('reads the last one, and finds all of them to take back', () => {
    expect(reminderIn([said('📌', 'p'), said(reminderAt(1_800_000_000), 'a'), said(reminderAt(1_900_000_000), 'b')])).toEqual({ at: 1_900_000_000, ids: ['a', 'b'] });
    expect(reminderIn([said('⏰', 'x'), said('📌', 'p')])).toBeNull();
  });

  it('offers times that are still to come, in the time of the user', () => {
    for (const now of [new Date(2026, 11, 30, 10), new Date(2026, 11, 30, 22), new Date(2027, 0, 4, 8)]) {
      const choices = reminderChoices(now);
      expect(choices.every(c => c.at * 1000 > now.getTime())).toBe(true);
      expect(choices.some(c => c.name === 'This evening')).toBe(now.getHours() < 17);
      const monday = new Date(choices.at(-1)!.at * 1000);
      expect([monday.getDay(), monday.getHours()]).toEqual([1, 9]);
      expect(monday.getDate()).not.toBe(now.getDate());
    }
  });

  it('gives the field what it takes back', () => {
    const at = Math.floor(new Date(2026, 11, 31, 9, 30).getTime() / 1000);
    expect(forField(at)).toBe('2026-12-31T09:30');
    expect(fromField(forField(at), 0)).toBe(at);
    expect(fromField('2020-01-01T00:00')).toBeNull(); // over
    expect(fromField('')).toBeNull();
  });
});
