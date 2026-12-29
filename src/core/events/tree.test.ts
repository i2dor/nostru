import { describe, expect, it } from 'vitest';
import { answeredId, countAnswers, treeOf, type Branch } from './tree';

type Post = { id: string; kind: number; created_at: number; tags: string[][] };
const note = (id: string, at: number, ...tags: string[][]): Post => ({ id, kind: 1, created_at: at, tags });
const comment = (id: string, at: number, to?: string): Post => ({ id, kind: 1111, created_at: at, tags: [['I', 'https://a.test/'], ['K', 'web'], ...(to ? [['e', to], ['k', '1111']] : [['i', 'https://a.test/'], ['k', 'web']])] });
const drawn = (branches: Branch<Post>[], depth = 0): string[] => branches.flatMap(b => [`${b.event.id}:${depth}`, ...drawn(b.answers, depth + 1)]);

describe('answers', () => {
  it('stand under the comment they answer, the newest talk first', () => {
    const tree = treeOf([comment('old', 1), comment('a2', 9, 'old'), comment('a1', 5, 'old'), comment('a11', 6, 'a1'), comment('new', 4), comment('lost', 2, 'gone')]);
    expect(drawn(tree)).toEqual(['new:0', 'lost:0', 'old:0', 'a1:1', 'a11:2', 'a2:1']);
    expect(tree.map(countAnswers)).toEqual([0, 0, 3]);
  });

  it('are found for notes too, with markers and without', () => {
    expect(answeredId(note('x', 1, ['e', 'root', '', 'root'], ['e', 'above', '', 'reply']))).toBe('above');
    expect(answeredId(note('x', 1, ['e', 'root', '', 'root']))).toBe('root');
    expect(answeredId(note('x', 1, ['e', 'root'], ['e', 'above']))).toBe('above');
    expect(answeredId(note('x', 1))).toBeUndefined();
    const tree = treeOf([note('b', 3, ['e', 'open', '', 'root'], ['e', 'a', '', 'reply']), note('a', 2, ['e', 'open', '', 'root'])]);
    expect(drawn(tree)).toEqual(['a:0', 'b:1']);
  });
});
