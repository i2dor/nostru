import { describe, it, expect } from 'vitest';
import { addressOf, isDeletedBy } from './deletion';

const note = { id: 'n1', pubkey: 'author', kind: 1, created_at: 100, tags: [] };
const article = { id: 'a1', pubkey: 'author', kind: 30023, created_at: 100, tags: [['d', 'my-text']] };

describe('isDeletedBy', () => {
  it('listens to the author and to nobody else', () => {
    const request = { kind: 5, created_at: 200, tags: [['e', 'n1'], ['k', '1']] };
    expect(isDeletedBy(note, [{ ...request, pubkey: 'author' }])).toBe(true);
    expect(isDeletedBy(note, [{ ...request, pubkey: 'someone' }])).toBe(false);
    expect(isDeletedBy(note, [])).toBe(false);
  });

  it('needs a deletion request for this very post', () => {
    expect(isDeletedBy(note, [{ kind: 7, pubkey: 'author', tags: [['e', 'n1']] }])).toBe(false);
    expect(isDeletedBy(note, [{ kind: 5, pubkey: 'author', tags: [['e', 'n2'], ['p', 'n1']] }])).toBe(false);
  });

  it('deletes an article by its address, but not a version written later', () => {
    const request = { kind: 5, pubkey: 'author', tags: [['a', '30023:author:my-text']] };
    expect(isDeletedBy(article, [{ ...request, created_at: 100 }])).toBe(true);
    expect(isDeletedBy(article, [{ ...request, created_at: 99 }])).toBe(false);
    expect(addressOf(note)).toBe(null);
  });
});
