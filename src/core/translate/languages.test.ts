import { describe, expect, it } from 'vitest';
import { LANGUAGES, languageOf, nameOf, readBy, readTranslation, targetOf, TRANSLATION } from './languages';

describe('languageOf', () => {
  it('reads what Chrome calls a language', () => {
    expect(['ro', 'pt-BR', 'iw', 'nb', 'zh-CN', 'zh-TW', 'zh_Hant_HK', 'EN-us'].map(languageOf)).toEqual(['ro', 'pt', 'he', 'no', 'zh', 'zh-Hant', 'zh-Hant', 'en']);
    expect(['und', 'la', '', 'x'].map(languageOf)).toEqual([null, null, null, null]);
  });

  it('has a name for each', () => {
    expect(nameOf('ro')).toBe('Romanian');
    expect(new Set(LANGUAGES.map(nameOf)).size).toBe(LANGUAGES.length);
  });
});

describe('what the user chose', () => {
  it('starts from the languages of Chrome', () => {
    expect(targetOf(TRANSLATION, ['ro-RO', 'en-US', 'en', 'de'])).toBe('ro');
    expect(readBy(TRANSLATION, ['ro-RO', 'en-US', 'en', 'de'])).toEqual(['en', 'de']);
    expect(targetOf(TRANSLATION, ['la'])).toBe('en');
  });

  it('goes by the choice after that, and drops what it does not know', () => {
    const mine = readTranslation({ how: 'off', to: 'de', reads: ['ro', 'de', 'ro', 'xx', 3] });
    expect(mine).toEqual({ how: 'off', to: 'de', reads: ['ro', 'de'] });
    expect(readBy(mine, ['en'])).toEqual(['ro']);
    expect(readTranslation(null)).toEqual(TRANSLATION);
    expect(readTranslation({ how: 'x', to: 'xx', reads: 'ro' })).toEqual(TRANSLATION);
  });
});
