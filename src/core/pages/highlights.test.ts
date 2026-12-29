import { afterEach, describe, expect, it, vi } from 'vitest';
import { commentOf, highlightTags, marksOn, paintMarks, tidyContext, type Mark } from './highlights';
import { isPageComment, pageOf } from './comments';

const PAGE = 'https://news.test/a';
const event = (over: object = {}) => ({ id: 'x', pubkey: 'friend', kind: 9802, created_at: 1000, content: 'Good words', tags: [['r', PAGE, 'source']], ...over });

afterEach(() => { vi.unstubAllGlobals(); });

describe('highlights', () => {
  it('name their page, what is around the words and what the user says', () => {
    expect(highlightTags({ text: 'Good words', page: PAGE, context: 'Some good words here' }, ' True ')).toEqual([['r', PAGE, 'source'], ['context', 'Some good words here'], ['comment', 'True']]);
    expect(highlightTags({ text: 'Good words', page: PAGE, context: 'Good words' }, ' ')).toEqual([['r', PAGE, 'source']]);
    expect(commentOf({ tags: [['comment', 'True']] })).toBe('True');
    expect(tidyContext(' Good words ', 'Good words')).toBe('');
    expect(tidyContext(5, 'x')).toBe('');
  });

  it('belong to the page that they come from', () => {
    expect(pageOf(event())).toBe(PAGE);
    expect(pageOf(event({ tags: [['r', 'https://other.test/', 'mention'], ['r', 'wss://relay.test'], ['r', PAGE]] }))).toBe(PAGE);
    expect(pageOf(event({ tags: [['e', 'post']] }))).toBeNull();
    expect(isPageComment(event(), 2000)).toBe(true);
    expect(isPageComment(event({ content: ' ' }), 2000)).toBe(false);
  });

  it('are marked only for the people of the user, on that page', () => {
    const events = [event(), event({ id: 'y', pubkey: 'stranger' }), event({ id: 'z', tags: [['r', 'https://news.test/b']] }), event({ id: 'c', kind: 1111 })];
    expect(marksOn(events, `${PAGE}/?utm_source=x#part`, new Set(['friend']))).toEqual([{ id: 'x', text: 'Good words', context: '' }]);
  });
});

describe('the colors on the page', () => {
  class Painted { ranges: unknown[]; constructor(...ranges: unknown[]) { this.ranges = ranges; } }
  const scrolled = vi.fn();
  const page = (texts: { data: string; hidden?: boolean }[]) => {
    const nodes = texts.map(text => ({ ...text, nodeName: '#text', nodeType: 3, parentElement: { scrollIntoView: () => scrolled(text.data) } }));
    const painted = new Map<string, Painted>();
    vi.stubGlobal('location', { href: PAGE });
    vi.stubGlobal('CSS', { highlights: painted });
    vi.stubGlobal('Highlight', Painted);
    vi.stubGlobal('NodeFilter', { SHOW_ELEMENT: 1, SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 });
    vi.stubGlobal('document', {
      body: {},
      createTreeWalker: () => { let at = -1; return { nextNode: () => ++at < nodes.length, get currentNode() { return nodes[at]; } }; },
      createRange: () => ({
        startContainer: null as unknown, from: 0, end: null as unknown, to: 0,
        setStart(node: unknown, at: number) { this.startContainer = node; this.from = at; },
        setEnd(node: unknown, at: number) { this.end = node; this.to = at; },
        getClientRects() { return (this.startContainer as { hidden?: boolean }).hidden ? [] : [{}]; },
      }),
    });
    const where = (name: string) => (painted.get(name)?.ranges ?? []).map(r => {
      const range = r as { startContainer: { data: string }; from: number; end: { data: string }; to: number };
      return [range.startContainer.data, range.from, range.end.data, range.to];
    });
    return where;
  };
  const mark = (text: string, context = '', id = text): Mark => ({ id, text, context });

  it('find words over several pieces of text, with other spaces and capitals', () => {
    const where = page([{ data: 'First the\n   ' }, { data: ' GOOD wo' }, { data: 'rds, then more' }]);
    paintMarks([mark('the good words')], '');
    expect(where('nostru')).toEqual([['First the\n   ', 6, 'rds, then more', 3]]);
  });

  it('take the place with the same words around it, and else one that can be seen', () => {
    const where = page([{ data: 'one two', hidden: true }, { data: 'one two' }, { data: 'here one two there' }]);
    paintMarks([mark('one two', 'here one two there')], '');
    expect(where('nostru')).toEqual([['here one two there', 5, 'here one two there', 12]]);
    paintMarks([mark('one two')], '');
    expect(where('nostru')).toEqual([['one two', 0, 'one two', 7]]);
  });

  it('scroll to the one that was asked for, and say when it is gone', () => {
    const where = page([{ data: 'one two three' }]);
    expect(paintMarks([mark('one'), mark('three')], 'three')).toBe(true);
    expect(scrolled).toHaveBeenCalledWith('one two three');
    expect(where('nostru-now')).toEqual([['one two three', 8, 'one two three', 13]]);
    expect(where('nostru')).toHaveLength(1);
    expect(paintMarks([mark('four')], 'four')).toBe(false);
    expect(where('nostru-now')).toEqual([]);
  });

  it('do nothing in a browser without them', () => {
    vi.stubGlobal('CSS', {});
    expect(paintMarks([mark('one')], 'one')).toBe(false);
  });
});
