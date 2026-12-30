import { describe, expect, it } from 'vitest';
import { namesIn, namesOf, peopleCalled, calledOrKeyed } from './names';

const profile = (pubkey: string, name: string, created_at = 1) => ({ pubkey, created_at, content: JSON.stringify({ name }) });

describe('names of people', () => {
  it('takes every name of a profile, and nothing else', () => {
    expect(namesIn('{"name":"ana","display_name":"Ana Pop","nip05":"ana@nostru.net","about":"x","displayName":""}')).toEqual(['ana', 'Ana Pop', 'ana@nostru.net']);
    expect(namesIn('{"name":7}')).toEqual([]);
    expect(namesIn('not json')).toEqual([]);
    expect(namesIn('null')).toEqual([]);
  });

  it('goes by the newest profile', () => {
    expect(namesOf([profile('a', 'new', 5), profile('a', 'old', 2)]).get('a')).toEqual(['new']);
    expect(namesOf([profile('a', 'old', 2), profile('a', 'new', 5)]).get('a')).toEqual(['new']);
  });

  it('finds people whatever the capitals and accents, in the order they came', () => {
    const names = namesOf([profile('a', 'Ștefan'), profile('b', 'Bob'), profile('c', 'STEFANIA')]);
    expect(peopleCalled(' stefan', ['c', 'b', 'a', 'd'], names)).toEqual(['c', 'a']);
    expect(peopleCalled('@bob', ['a', 'b'], names)).toEqual(['b']);
    expect(peopleCalled('  ', ['a', 'd'], names)).toEqual(['a', 'd']);
  });
});

describe('calledOrKeyed', () => {
  it('finds people by name, or by the beginning of their key', () => {
    const [a, b] = ['aa'.repeat(32), 'bb'.repeat(32)];
    const find = (text: string) => calledOrKeyed(text, [a, b], new Map([[a, ['Ștefan']]]), pubkey => `npub1${pubkey}`);
    expect(find('')).toEqual([a, b]);
    expect(find('stef')).toEqual([a]);
    expect(find('nostr:npub1bbb')).toEqual([b]);
    expect(find('BBBBBB')).toEqual([b]);
    expect(find('bbb')).toEqual([]);
  });
});
