import { describe, expect, it, vi } from 'vitest';

vi.mock('../sanitize', () => ({ sanitizeHtml: (html: string) => html }));

import { articleHtml, isTooHeavy, plainArticle } from './article';

describe('articles', () => {
  it('turns an ordinary article into a page', () => {
    const text = '# One\n\nSome *words* and a [link](https://a.example).\n\n> a quote\n> > in a quote\n\n- a\n  - b\n    - c\n\n```\nlet a = b[1] * c[2];\n```\n';
    expect(isTooHeavy(text)).toBe(false);
    expect(articleHtml(text)).toContain('<h1>One</h1>');
    expect(isTooHeavy(`${text}\n`.repeat(500))).toBe(false);
    expect(isTooHeavy(`${'Long words of a paragraph, as people write them! '.repeat(200)}\n\n`.repeat(10))).toBe(false);
    expect(isTooHeavy('| a        | b!        |        c |\n'.repeat(300))).toBe(false);
    expect(isTooHeavy(`---\n\n${'-'.repeat(300)}\n\n${'* '.repeat(3)}\n`)).toBe(false);
  });

  it('shows what is made to stop the browser as plain text, and at once', () => {
    const started = Date.now();
    for (const heavy of ['>'.repeat(3000) + 'a', '- '.repeat(5000) + 'a', '1. '.repeat(100) + 'a', '*a '.repeat(60_000), '_a '.repeat(5000), '~~a '.repeat(60_000), '[a]('.repeat(60_000),
      '!'.repeat(80_000), `[a](${'\t'.repeat(80_000)}`, `[a](${' '.repeat(80_000)}`, `[a](${'\u00a0'.repeat(4000)}`, '\\'.repeat(200_000), '<b>'.repeat(80_000), '\n\t'.repeat(40_000),
      Array.from({ length: 900 }, (_, i) => `${' '.repeat(i * 2)}- a`).join('\n'), 'a'.repeat(300_001)]) {
      expect(articleHtml(heavy)).toBeNull();
    }
    expect(Date.now() - started).toBeLessThan(2000);
    expect(plainArticle('a'.repeat(400_000)).length).toBe(300_003);
  });
});
