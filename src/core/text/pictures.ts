import type { ArticleText } from '../store/articles';

// Until an article is published, its pictures have short names in its text: ![](picture-1). Publishing puts the
// addresses in their place.
const IN_TEXT = /(!\[[^\]\n]*\]\()(picture-\d{1,4})(?=[\s)])/g;
const NAME = /^picture-(\d{1,4})$/;

export const pictureText = (name: string) => `![](${name})`;

export function nextName(names: string[]): string {
  return `picture-${Math.max(0, ...names.map(name => Number(NAME.exec(name)?.[1] ?? 0))) + 1}`;
}

// The names that the article uses, each once, the cover first
export function picturesIn({ text, image }: Pick<ArticleText, 'text' | 'image'>): string[] {
  return [...new Set([...(NAME.test(image.trim()) ? [image.trim()] : []), ...[...text.matchAll(IN_TEXT)].map(found => found[2])])];
}

export function withAddresses<T extends Pick<ArticleText, 'text' | 'image'>>(article: T, addressOf: (name: string) => string | undefined): T {
  return {
    ...article,
    image: addressOf(article.image.trim()) ?? article.image,
    text: article.text.replace(IN_TEXT, (whole, before: string, name: string) => { const address = addressOf(name); return address ? before + address : whole; }),
  };
}

// For the preview: the text goes through the same cleaning as every article, which lets only https addresses pass.
// So each picture has such an address on the way, one that leads nowhere, and gets its real place after it.
const onTheWay = (name: string) => `https://${name}.nostru.invalid/`;

export const forPreview = (text: string, here: ReadonlyMap<string, string>): string =>
  withAddresses({ text, image: '' }, name => (here.has(name) ? onTheWay(name) : undefined)).text;

export function putPreviews(html: string, here: ReadonlyMap<string, string>): string {
  let out = html;
  for (const [name, place] of here) out = out.replaceAll(`src="${onTheWay(name)}"`, `src="${place}"`);
  return out;
}
