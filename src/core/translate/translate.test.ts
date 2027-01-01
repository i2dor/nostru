import { beforeEach, describe, expect, it, vi } from 'vitest';
import { knowsPair, languageOfText, translateAround, translatedBefore, translatePost, whenReady } from './translate';

const loud = async (words: string) => words.toUpperCase();

describe('translateAround', () => {
  it('leaves links, names, hashtags and the shape of the text alone', async () => {
    const npub = 'nostr:npub1' + 'q'.repeat(20);
    expect(await translateAround(`hola ${npub}, mira  \n\n https://a.test/Hola?x=1 #hola que tal $& $1`, loud))
      .toBe(`HOLA ${npub}, MIRA  \n\n https://a.test/Hola?x=1 #hola QUE TAL $& $1`);
  });

  it('keeps the words apart from a hashtag or a link, also where the original had no space', async () => {
    const without = async (words: string) => words.replace(/^'s /, '');
    expect(await translateAround("Wasabi and #WabiSabi's anonymous credentials", without)).toBe('Wasabi and #WabiSabi anonymous credentials');
    expect(await translateAround('#România, ce mai faci', loud)).toBe('#România, CE MAI FACI');
    expect(await translateAround('uno\ndos', loud)).toBe('UNO\nDOS');
  });

  it('asks for nothing where there are no words', async () => {
    const ask = vi.fn(loud);
    expect(await translateAround('🚀 21 \n ... https://a.test', ask)).toBe('🚀 21 \n ... https://a.test');
    expect(ask).not.toHaveBeenCalled();
  });

  it('stops at the end of a very long text, and keeps the rest', async () => {
    const text = `${'a'.repeat(20000)}bcd`;
    expect(await translateAround(text, loud)).toBe(`${'A'.repeat(20000)}bcd`);
  });
});

describe('languageOfText', () => {
  const says = (isReliable: boolean, ...languages: [string, number][]) =>
    vi.stubGlobal('chrome', { i18n: { detectLanguage: vi.fn(async () => ({ isReliable, languages: languages.map(([language, percentage]) => ({ language, percentage })) })) } });

  it('takes only a sure answer about enough words', async () => {
    says(true, ['en', 20], ['es', 80]);
    expect(await languageOfText('buenos dias a todos')).toBe('es');
    expect(await languageOfText('hola https://a.test/una/direccion/muy/larga #etiquetalarga')).toBeNull();
    says(true, ['es', 50], ['pt', 50]);
    expect(await languageOfText('buenos dias a todos')).toBeNull();
    says(false, ['es', 99]);
    expect(await languageOfText('buenos dias a todos')).toBeNull();
    says(true, ['und', 99]);
    expect(await languageOfText('buenos dias a todos')).toBeNull();
  });
});

describe('translatePost', () => {
  const create = vi.fn();
  const destroy = vi.fn();
  beforeEach(() => {
    create.mockReset().mockImplementation(async () => ({ translate: loud, destroy }));
    vi.stubGlobal('Translator', { create, availability: async ({ sourceLanguage }: { sourceLanguage: string }) => (sourceLanguage === 'el' ? 'unavailable' : 'downloadable') });
  });

  it('opens a translator at once, uses it again, and remembers the text', async () => {
    const first = translatePost('uno dos', 'es', 'ro', () => {});
    expect(create).toHaveBeenCalledTimes(1); // before anything is awaited: the click counts only for a moment
    expect(await first).toBe('UNO DOS');
    expect(await translatePost('tres', 'es', 'ro', () => {})).toBe('TRES');
    expect(await translatePost('uno dos', 'es', 'ro', () => {})).toBe('UNO DOS');
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('tries again after a failure', async () => {
    create.mockRejectedValueOnce(new Error('no'));
    await expect(translatePost('un deux', 'fr', 'ro', () => {})).rejects.toThrow();
    expect(await translatePost('un deux', 'fr', 'ro', () => {})).toBe('UN DEUX');
  });

  it('closes the oldest when there are too many', async () => {
    await translatePost('eins', 'de', 'ro', () => {});
    await translatePost('uno', 'it', 'ro', () => {});
    await translatePost('um', 'pt', 'ro', () => {});
    await translatePost('en to', 'da', 'ro', () => {});
    await translatePost('yksi', 'fi', 'ro', () => {});
    await vi.waitFor(() => expect(destroy).toHaveBeenCalled());
  });

  it('says when a language is there, so that other posts need no click', async () => {
    const tell = vi.fn();
    const gone = vi.fn();
    expect(await knowsPair('sv', 'ro')).toBe(true);
    whenReady('sv', 'ro', tell);
    whenReady('sv', 'ro', gone)();
    expect(tell).not.toHaveBeenCalled();
    await translatePost('ett', 'sv', 'ro', () => {});
    expect(tell).toHaveBeenCalledTimes(1);
    expect(gone).not.toHaveBeenCalled();
    whenReady('sv', 'ro', tell);
    expect(tell).toHaveBeenCalledTimes(2);
    expect(translatedBefore('ett', 'ro')).toEqual({ from: 'sv', text: 'ETT' });
  });

  it('knows which languages Chrome cannot do', async () => {
    expect(await knowsPair('el', 'ro')).toBe(false);
    expect(await knowsPair('hu', 'ro')).toBe(true);
  });
});
