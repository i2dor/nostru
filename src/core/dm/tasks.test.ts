import { describe, expect, it } from 'vitest';
import { countTasks, enterInTasks, linesOf, tick, toggleTasks, withoutEmptyTasks } from './tasks';

const list = 'Shop\n- [ ] milk\n* [x] bread\n  - [ ] rye';

describe('checklists', () => {
  it('knows them by their marks', () => {
    expect(linesOf(list).map(l => l.done)).toEqual([null, false, true, false]);
    expect(countTasks(list)).toEqual({ done: 1, all: 3 });
    expect(countTasks('a [x] b\n-[ ] c')).toEqual({ done: 0, all: 0 });
  });

  it('ticks one, and only that one', () => {
    expect(tick(list, 0)).toBe('Shop\n- [x] milk\n* [x] bread\n  - [ ] rye');
    expect(tick(tick(list, 2), 1)).toBe('Shop\n- [ ] milk\n* [ ] bread\n  - [x] rye');
    expect(tick('- [ ] a [ ] b', 0)).toBe('- [x] a [ ] b');
    expect(tick(list, 9)).toBe(list);
  });

  it('makes a list of lines, and lines of a list', () => {
    expect(toggleTasks('milk\n\n- bread')).toBe('- [ ] milk\n\n- [ ] bread');
    expect(toggleTasks('- [ ] milk\n\n- [x] bread')).toBe('milk\n\nbread');
    expect(toggleTasks(' ')).toBe('- [ ] ');
  });

  it('goes on with Enter, and ends on an empty line', () => {
    const text = '- [ ] milk';
    const next = enterInTasks(text, text.length)!;
    expect(next).toEqual({ text: '- [ ] milk\n- [ ] ', caret: 17 });
    expect(enterInTasks(next.text, next.caret)).toEqual({ text: '- [ ] milk\n', caret: 11 });
    expect(enterInTasks('- [x] milk bread', 10)).toEqual({ text: '- [x] milk\n- [ ] bread', caret: 17 });
    expect(enterInTasks('milk', 4)).toBeNull();
    expect(enterInTasks(text, 2)).toBeNull();
  });

  it('leaves out what has no words', () => {
    expect(withoutEmptyTasks('- [ ] milk\n- [ ] \n- [ ]')).toBe('- [ ] milk');
    expect(withoutEmptyTasks('- [ ] ')).toBe('');
  });
});
