// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { articleHtml } from '../events/article';
import { asArticle, readArticle, translateArticle, translateLaidOut } from './translateArticle';

const loud = async (words: string) => words.toUpperCase();

describe('an article in another language', () => {
  it('changes the words, and nothing around them', async () => {
    const html = articleHtml('# Hola\n\nEs **muy** bueno, [mira](https://a.test/mira) `codigo uno`\n\n```\nconst hola = 1\n```\n\n![un gato](https://a.test/gato.jpg)\n\n- uno\n- dos')!;
    const parts: number[] = [];
    const out = await translateLaidOut(html, loud, part => parts.push(part));
    expect(out).toContain('<h1>HOLA</h1>');
    expect(out).toContain('ES <strong>MUY</strong> BUENO, <a href="https://a.test/mira"');
    expect(out).toContain('>MIRA</a> <code>codigo uno</code>');
    expect(out).toContain('const hola = 1');
    expect(out).toContain('src="https://a.test/gato.jpg"');
    expect(out).toContain('<li>UNO</li>');
    expect(parts.at(-1)).toBe(1);
  });

  it('keeps the space beside bold words when the translation loses it', async () => {
    expect(await translateLaidOut('<p>es <b>muy</b> bueno</p>', async words => ` ${words.trim()}`)).toBe('<p>es <b>muy</b> bueno</p>');
  });

  it('shows words as words, also when they look like a page', async () => {
    expect(await translateLaidOut('<p>hola</p>', async () => '<img src=x onerror=alert(1)>')).toBe('<p>&lt;img src=x onerror=alert(1)&gt;</p>');
  });

  describe('with its title', () => {
    const create = vi.fn(async () => ({ translate: loud, destroy() {} }));
    beforeEach(() => { create.mockClear(); vi.stubGlobal('Translator', { create, availability: async () => 'available' }); });

    it('is translated once, and a second look finds it', async () => {
      const both = asArticle('Hola amigos', '<p>que tal</p>');
      const made = await translateArticle(both, 'es', 'en', () => {});
      expect(readArticle(made)).toEqual({ title: 'HOLA AMIGOS', html: '<p>QUE TAL</p>' });
      expect(await translateArticle(both, 'es', 'en', () => {})).toBe(made);
      expect(create).toHaveBeenCalledTimes(1);
    });
  });
});
