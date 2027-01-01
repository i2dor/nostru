import { describe, expect, it } from 'vitest';
import { coloursOf } from './colours';

const person = (n: number) => n.toString(16).padStart(8, '0').repeat(8);

describe('the colours of the people in a group', () => {
  it('are all different, and the same whoever looks', () => {
    const people = [3, 13, 23, 4, 5, 6, 7, 8, 9, 33].map(person);
    const mine = coloursOf(people, 10);
    expect(new Set(mine.values()).size).toBe(10);
    expect(coloursOf([...people].reverse(), 10)).toEqual(mine);
  });
  it('are used again only when there are more people than colours', () => {
    const colours = [...coloursOf(Array.from({ length: 25 }, (_, i) => person(i * 10)), 10).values()];
    expect(colours).toHaveLength(25);
    for (const colour of colours) expect(colour).toBeLessThan(10);
  });
});
