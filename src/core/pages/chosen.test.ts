// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chosenOnPage, readChosen, tidyChosen } from './chosen';

function mark(selector: string, from: number, to: number) {
  const words = document.querySelector(selector)!.firstChild!;
  const range = document.createRange();
  range.setStart(words, from);
  range.setEnd(words, to);
  getSelection()!.removeAllRanges();
  getSelection()!.addRange(range);
}

beforeEach(() => {
  document.body.innerHTML = '<p>Most of the work is waiting. The dough does the rest.</p><div contenteditable="true">a secret plan</div>';
  Object.defineProperty(HTMLElement.prototype, 'innerText', { configurable: true, get() { return this.textContent; } }); // jsdom has none
  getSelection()!.removeAllRanges();
});

describe('the words that are marked on a page', () => {
  it('come with those around them', () => {
    expect(chosenOnPage(100)).toBeNull();
    mark('p', 29, 53);
    expect(chosenOnPage(100)).toEqual(['The dough does the rest.', 'Most of the work is waiting. The dough does the rest.']);
    expect(chosenOnPage(10)).toBeNull();
  });

  it('are not those that the user writes there', () => {
    mark('div', 2, 8);
    expect(chosenOnPage(100)).toBeNull();
  });

  it('are checked, and a closed page gives none', async () => {
    expect(tidyChosen(['  Bread  ', 'Bread'])).toEqual({ text: 'Bread', context: '' });
    for (const bad of [null, 'x', [1, 2], ['...', ''], ['a', ''], ['x'.repeat(6000), '']]) expect(tidyChosen(bad)).toBeNull();
    vi.stubGlobal('chrome', { scripting: { executeScript: async () => { throw new Error('no'); } } });
    expect(await readChosen(1)).toBeNull();
  });
});
