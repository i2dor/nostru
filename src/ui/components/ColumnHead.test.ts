import { describe, expect, it, vi } from 'vitest';

vi.mock('../feed/hooks', () => ({ useProfile: vi.fn(() => null) }));

import { nameOf } from './ColumnHead';

const me = 'a'.repeat(64);
const other = 'b'.repeat(64);
const event = (tags: string[][] = []) => ({ id: '1', pubkey: other, tags }) as never;

describe('the name of a column', () => {
  it('says whose it is', () => {
    expect(nameOf({ view: 'profile', pubkey: other }, me)).toEqual({ text: '{name}', who: other });
    expect(nameOf({ view: 'thread', event: event() }, me)).toEqual({ text: 'Post by {name}', who: other });
    expect(nameOf({ view: 'conversation', people: [other] }, me)).toEqual({ text: 'Messages with {name}', who: other });
  });

  it('knows the notes to oneself and groups', () => {
    expect(nameOf({ view: 'conversation', people: [me] }, me)).toEqual({ text: 'Notes to yourself' });
    expect(nameOf({ view: 'conversation', people: [other, 'c'.repeat(64)] }, me)).toEqual({ text: 'Group' });
    expect(nameOf({ view: 'conversation', people: [other, 'c'.repeat(64)], subject: 'Trip' }, me)).toEqual({ text: 'Trip' });
  });

  it('takes the title, or says what it is', () => {
    expect(nameOf({ view: 'live', event: event([['title', ' Radio ']]) }, me)).toEqual({ text: 'Radio' });
    expect(nameOf({ view: 'live', event: event() }, me)).toEqual({ text: 'Live' });
    expect(nameOf({ view: 'article', event: event([['title', '']]) }, me)).toEqual({ text: 'Article' });
    expect(nameOf({ view: 'search', query: '#nostr' }, me)).toEqual({ text: '#nostr' });
  });
});
