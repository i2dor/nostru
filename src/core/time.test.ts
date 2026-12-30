import { describe, expect, it } from 'vitest';
import { exactTime, isAhead, relativeTime } from './time';

const now = new Date(2026, 11, 30, 11, 36).getTime();
const at = (...date: [number, number, number, number, number]) => new Date(...date).getTime() / 1000;

describe('the time of a post', () => {
  it('knows one that is dated too far ahead', () => {
    expect(isAhead(now / 1000 + 14 * 60, now)).toBe(false);
    expect(isAhead(now / 1000 + 16 * 60, now)).toBe(true);
    expect(isAhead(undefined, now)).toBe(false);
  });

  it('is short in lists', () => {
    const ago = (seconds: number) => relativeTime(now / 1000 - seconds, now);
    expect([-5, 47, 31 * 60, 13 * 3600, 3 * 86400].map(ago)).toEqual(['0s', '47s', '31m', '13h', '3d']);
  });

  it('names the year only when it is another one', () => {
    expect(relativeTime(at(2026, 5, 12, 9, 0), now)).not.toContain('2026');
    expect(relativeTime(at(2024, 5, 12, 9, 0), now)).toContain('2024');
  });

  it('has the day, the year, the hour and the minute when it is exact', () => {
    const text = exactTime(at(2026, 11, 30, 11, 5));
    for (const part of ['30', '2026', '11', '05']) expect(text).toContain(part);
  });
});
