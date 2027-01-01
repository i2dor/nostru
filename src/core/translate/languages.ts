// The languages that Chrome translates on the computer (developer.chrome.com/docs/ai/translator-api)
export const LANGUAGES = ['ar', 'bg', 'bn', 'cs', 'da', 'de', 'el', 'en', 'es', 'fi', 'fr', 'he', 'hi', 'hr', 'hu', 'id', 'it', 'ja', 'kn', 'ko', 'lt', 'mr', 'nl', 'no', 'pl', 'pt', 'ro', 'ru', 'sk', 'sl', 'sv', 'ta', 'te', 'th', 'tr', 'uk', 'vi', 'zh', 'zh-Hant'];

const OTHER_NAMES: Record<string, string> = { iw: 'he', in: 'id', nb: 'no', nn: 'no', mo: 'ro' };

// What Chrome says about a text or about itself, such as pt-BR, zh-TW or iw, as one of them
export function languageOf(tag: string): string | null {
  const [first, ...rest] = tag.split(/[-_]/);
  const code = first.toLowerCase();
  if (code === 'zh') return rest.some(part => /^(hant|tw|hk|mo)$/i.test(part)) ? 'zh-Hant' : 'zh';
  const known = OTHER_NAMES[code] ?? code;
  return LANGUAGES.includes(known) ? known : null;
}

let names: Intl.DisplayNames | undefined;
export function nameOf(language: string): string {
  names ??= new Intl.DisplayNames(['en'], { type: 'language' });
  return names.of(language) ?? language;
}

export const HOW = ['auto', 'ask', 'off'] as const; // by itself, after a click, never

export interface Translation {
  how: (typeof HOW)[number];
  to: string | null; // null is the language of Chrome
  reads: string[] | null; // posts in them need no translation; null is what Chrome knows about the user
}

export const TRANSLATION: Translation = { how: 'auto', to: null, reads: null };

export function readTranslation(raw: unknown): Translation {
  const { how, to, reads } = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const known = (v: unknown): v is string => typeof v === 'string' && LANGUAGES.includes(v);
  return { how: HOW.find(h => h === how) ?? TRANSLATION.how, to: known(to) ? to : null, reads: Array.isArray(reads) ? [...new Set(reads.filter(known))] : null };
}

const ofChrome = (chromes: readonly string[]) => [...new Set(chromes.map(languageOf).filter(l => l !== null))];

export const targetOf = ({ to }: Translation, chromes: readonly string[]): string => to ?? ofChrome(chromes)[0] ?? 'en';

// Without the one that posts are translated into, which the user reads anyway
export const readBy = (rules: Translation, chromes: readonly string[]): string[] =>
  (rules.reads ?? ofChrome(chromes)).filter(l => l !== targetOf(rules, chromes));
