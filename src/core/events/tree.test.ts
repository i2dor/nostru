import { describe, expect, it } from 'vitest';
import { nip19 } from 'nostr-tools';
import { answeredId, answeredIds, countAnswers, treeOf, type Branch } from './tree';

type Post = { id: string; kind: number; created_at: number; tags: string[][] };
const note = (id: string, at: number, ...tags: string[][]): Post => ({ id, kind: 1, created_at: at, tags });
const comment = (id: string, at: number, to?: string): Post => ({ id, kind: 1111, created_at: at, tags: [['I', 'https://a.test/'], ['K', 'web'], ...(to ? [['e', to], ['k', '1111']] : [['i', 'https://a.test/'], ['k', 'web']])] });
const drawn = (branches: Branch<Post>[], depth = 0): string[] => branches.flatMap(b => [`${b.event.id.replace(/^(?:00)+/, '')}:${depth}`, ...drawn(b.answers, depth + 1)]);

// The number of a post, from a word: only real ones count
const id = (word: string) => Array.from(word, letter => letter.charCodeAt(0).toString(16)).join('').padStart(64, '0');
const words = (branches: Branch<Post>[]) => drawn(branches).map(line => { const [hex, depth] = line.split(':'); return `${(hex.match(/../g) ?? []).map(h => String.fromCharCode(parseInt(h, 16))).join('')}:${depth}`; });

describe('answers', () => {
  it('stand under the comment they answer, the newest talk first', () => {
    const one = (word: string, at: number, to?: string) => comment(id(word), at, to && id(to));
    const tree = treeOf([one('old', 1), one('a2', 9, 'old'), one('a1', 5, 'old'), one('a11', 6, 'a1'), one('new', 4), one('lost', 2, 'gone')]);
    expect(words(tree)).toEqual(['new:0', 'lost:0', 'old:0', 'a1:1', 'a11:2', 'a2:1']);
    expect(tree.map(countAnswers)).toEqual([0, 0, 3]);
  });

  it('are found for notes too, with markers and without', () => {
    const [root, above] = [id('root'), id('above')];
    expect(answeredId(note('x', 1, ['e', root, '', 'root'], ['e', above, '', 'reply']))).toBe(above);
    expect(answeredId(note('x', 1, ['e', root, '', 'root']))).toBe(root);
    expect(answeredId(note('x', 1, ['e', root], ['e', above]))).toBe(above);
    expect(answeredId(note('x', 1))).toBeUndefined();
    const tree = treeOf([note(id('b'), 3, ['e', id('open'), '', 'root'], ['e', id('a'), '', 'reply']), note(id('a'), 2, ['e', id('open'), '', 'root'])]);
    expect(words(tree)).toEqual(['a:0', 'b:1']);
  });

  it('never name something that is not the number of a post', () => {
    expect(answeredId(note('x', 1, ['e', 'root', '', 'root'], ['e'], ['e', '', '', 'reply']))).toBeUndefined();
    expect(answeredId(comment('x', 1, 'F'.repeat(64)))).toBeUndefined();
  });
});

describe('a quoted post', () => {
  const id = 'c'.repeat(64);
  const above = 'd'.repeat(64);

  it('is not above the one that quotes it, however the app names it', () => {
    expect(answeredIds(note('x', 1, ['e', id, '', 'mention']))).toEqual([]);
    expect(answeredIds(note('x', 1, ['e', id], ['q', id]))).toEqual([]);
    for (const link of [nip19.noteEncode(id), nip19.neventEncode({ id })]) {
      const quote = { ...note('x', 1, ['e', id]), content: `Look at this\n\nnostr:${link}` };
      expect(answeredIds(quote)).toEqual([]);
      expect(answeredId(quote)).toBeUndefined();
    }
  });

  it('does not hide the post that a reply with a quote answers', () => {
    const reply = note('x', 1, ['e', above, '', 'root'], ['e', id, '', 'mention'], ['q', id]);
    expect(answeredIds(reply)).toEqual([above]);
    expect(answeredId(reply)).toBe(above);
    expect(answeredIds({ ...note('x', 1, ['e', above, '', 'reply']), content: `nostr:${nip19.noteEncode(above)}` })).toEqual([above]);
  });

  it('stays the answered one in a comment', () => {
    expect(answeredId(comment('x', 1, id))).toBe(id);
  });
});
