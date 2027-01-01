import { describe, expect, it } from 'vitest';
import { tick } from '../dm/tasks';
import { applyFormat, changeOf, countWords, enterInList, putBlock, type Format } from './format';
import { blocksOf, spansOf, withoutMarks } from './simple';

// The selection stands between two | in these texts, or is one | alone
const use = (written: string, format: Format) => {
  const start = written.indexOf('|');
  const end = written.lastIndexOf('|');
  const text = written.replaceAll('|', '');
  const { text: after, start: a, end: b } = applyFormat({ text, start, end: end === start ? start : end - 1 }, format);
  return a === b ? `${after.slice(0, a)}|${after.slice(a)}` : `${after.slice(0, a)}|${after.slice(a, b)}|${after.slice(b)}`;
};

describe('the buttons', () => {
  it('put signs around words, and take them off again', () => {
    expect(use('a |big| day', 'bold')).toBe('a **|big|** day');
    expect(use('a **|big|** day', 'bold')).toBe('a |big| day');
    expect(use('a |**big**| day', 'bold')).toBe('a |big| day');
    expect(use('a |big |day', 'italic')).toBe('a _|big|_ day'); // not around the space
    expect(use('so |', 'bold')).toBe('so **|**');
    expect(use('so **|**', 'bold')).toBe('so |');
    expect(use('|one\n\ntwo|', 'bold')).toBe('|**one**\n\n**two**|');
    expect(use('|**one**\n**two**|', 'bold')).toBe('|one\ntwo|');
  });

  it('change whole lines, also from one kind to another', () => {
    expect(use('first\nsec|ond', 'heading')).toBe('first\n## sec|ond');
    expect(use('## sec|ond', 'heading')).toBe('sec|ond');
    expect(use('## sec|ond', 'small-heading')).toBe('### sec|ond');
    expect(use('|one\ntwo\n|three', 'list')).toBe('|- one\n- two|\nthree');
    expect(use('|- one\n- two|', 'numbers')).toBe('|1. one\n2. two|');
    expect(use('|1. one\n2. two|', 'numbers')).toBe('|one\ntwo|');
    expect(use('|a\n\nb|', 'quote')).toBe('|> a\n\n> b|');
    expect(use('|', 'list')).toBe('- |');
  });

  it('make links, blocks of code and lines', () => {
    expect(use('see |this| now', 'link')).toBe('see [this](|https://|) now');
    expect(use('see |https://a.test| now', 'link')).toBe('see [|](https://a.test) now');
    expect(use('|a\nb|', 'code')).toBe('```\na\nb\n```\n\n|');
    expect(use('above|', 'line')).toBe('above\n\n---\n\n|');
    expect(putBlock({ text: 'a\n\nb', start: 1, end: 1 }, '![](x)', 2)).toEqual({ text: 'a\n\n![](x)\n\nb', start: 5, end: 5 });
  });

  it('go on with a list at Enter, and end it on an empty line', () => {
    expect(enterInList('- milk', 6)).toEqual({ text: '- milk\n- ', caret: 9 });
    expect(enterInList('9. a', 4)?.text).toBe('9. a\n10. ');
    expect(enterInList('- milk\n- ', 9)).toEqual({ text: '- milk\n', caret: 7 });
    expect(enterInList('milk', 4)).toBeNull();
    expect(enterInList('- [ ] milk', 10)).toBeNull(); // tasks have their own way
  });

  it('change only the place that is different', () => {
    expect(changeOf('a big day', 'a **big** day')).toEqual({ from: 2, to: 5, put: '**big**' });
    expect(changeOf('aa', 'aaa')).toEqual({ from: 2, to: 2, put: 'a' });
    expect(changeOf('abc', '')).toEqual({ from: 0, to: 3, put: '' });
    expect(countWords("Ce mai faci, don't know: 21")).toBe(6);
  });
});

describe('formatting in notes', () => {
  it('finds what is meant', () => {
    expect(spansOf('a **big** and _small_ ~~old~~ `x_y_z`')).toEqual([
      { text: 'a ' }, { text: 'big', bold: true }, { text: ' and ' }, { text: 'small', italic: true }, { text: ' ' },
      { text: 'old', strike: true }, { text: ' ' }, { text: 'x_y_z', code: true },
    ]);
    expect(spansOf('**very _big_**')).toEqual([{ text: 'very ', bold: true }, { text: 'big', bold: true, italic: true }]);
    expect(spansOf('[here](https://a.test/x) or https://b.test/a_b_c.')).toEqual([
      { text: 'here', href: 'https://a.test/x' }, { text: ' or ' }, { text: 'https://b.test/a_b_c', href: 'https://b.test/a_b_c' }, { text: '.' },
    ]);
  });

  it('leaves codes, names and sums alone', () => {
    for (const text of ['2*3*4 = 24', 'my_file_name.txt', 'a ** b ** c', '5 * 3 * 2', 'x**y**z', '[no](javascript:alert)', '#tag', '<b>x</b>']) {
      expect(spansOf(text)).toEqual([{ text }]);
    }
    expect(blocksOf('#tag')).toEqual([{ kind: 'text', text: '#tag' }]);
  });

  it('counts tasks the way a tick does, also after a block of code', () => {
    const text = '# Trip\n- [ ] bag\n```\n- [ ] code\n```\n- [x] map\n- shoes\n---\n> go';
    const blocks = blocksOf(text);
    expect(blocks.map(b => b.kind)).toEqual(['heading', 'task', 'code', 'task', 'item', 'line', 'quote']);
    const map = blocks[3];
    expect(map).toMatchObject({ text: 'map', done: true, task: 2 });
    expect(tick(text, 2)).toContain('- [ ] map');
    expect(blocksOf('```\nnever closed')[0]).toEqual({ kind: 'text', text: '```' });
  });

  it('is quick with a text made to be slow', () => {
    const start = performance.now();
    spansOf('**a '.repeat(20_000));
    spansOf('_a **b ~~c '.repeat(180));
    expect(performance.now() - start).toBeLessThan(500);
  });

  it('goes away for a short post', () => {
    expect(withoutMarks('## Hello\n**one** and [this](https://a.test)\n- _two_\n- [x] `three`')).toBe('Hello\none and this (https://a.test)\n- two\n- [x] three');
  });
});
