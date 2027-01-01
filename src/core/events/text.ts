// What is not words in a post: links, hashtags, names and quotes, Lightning invoices
export const TOKENS = /(https?:\/\/\S+)|(#[\p{L}\p{M}\p{N}_-]+)|(nostr:[a-z0-9]+)|((?:lightning:)?\blnbc[a-z0-9]{100,})/giu;

type Part = { kind: string };
type Text = { kind: 'text'; value: string };

const isText = (part: Part | undefined): part is Text => part?.kind === 'text';

// The words of a post, without the links that are shown as a picture, a video or a card.
// The empty lines around such a link go too, since nothing stands there any more.
export function wordsOf<T extends Part>(parts: T[], shownApart: (part: T) => boolean): T[] {
  const out: T[] = [];
  for (const part of parts) {
    if (shownApart(part)) continue;
    const before = out[out.length - 1];
    if (!isText(part) || !isText(before)) { out.push(part); continue; }
    const gap = /\n\s*$/.test(before.value) || /^\s*\n/.test(part.value);
    out[out.length - 1] = { ...before, value: gap ? `${before.value.trimEnd()}\n\n${part.value.trimStart()}` : before.value + part.value };
  }
  const first = out[0];
  if (isText(first)) out[0] = { ...first, value: first.value.trimStart() };
  const last = out[out.length - 1];
  if (isText(last)) out[out.length - 1] = { ...last, value: last.value.trimEnd() };
  return out;
}
