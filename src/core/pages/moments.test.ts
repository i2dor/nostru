import { describe, expect, it } from 'vitest';
import { cutAtMoments, momentText, secondsOf } from './moments';

describe('moments of a video in a comment', () => {
  const found = (text: string) => cutAtMoments(text).filter((_, i) => i % 2);

  it('are found as people write them, and no other numbers', () => {
    expect(cutAtMoments('At 12:34, and (1:02:03).')).toEqual(['At ', '12:34', ', and (', '1:02:03', ').']);
    expect(found('0:07 and 59:59')).toEqual(['0:07', '59:59']);
    expect(found('12:60, 1:2, 3:4:5, 2026:01:02:03, 1.12:30, http://a.test:8080/12:30/')).toEqual([]);
  });

  it('are seconds, and stand apart from the words before them', () => {
    expect([secondsOf('0:07'), secondsOf('12:34'), secondsOf('1:02:03')]).toEqual([7, 754, 3723]);
    expect([momentText(754, ''), momentText(754, 'Look'), momentText(3723, 'Look ')]).toEqual(['12:34 ', ' 12:34 ', '1:02:03 ']);
  });
});
