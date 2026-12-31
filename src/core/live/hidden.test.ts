import { describe, expect, it } from 'vitest';
import { hides, readHidden } from './hidden';

const [A, B] = ['aa'.repeat(32), 'bb'.repeat(32)];

describe('what the host hid from the chat', () => {
  it('takes only keys, and not without end', () => {
    expect(readHidden({ messages: [A, A, 'x', 3], people: [B] })).toEqual({ messages: [A], people: [B] });
    for (const said of [undefined, null, 'x', {}, { messages: [A] }, { messages: A, people: [] }]) expect(readHidden(said)).toBeNull();
    const many = Array.from({ length: 1000 }, (_, i) => i.toString(16).padStart(64, '0'));
    expect(readHidden({ messages: many, people: [] })!.messages).toHaveLength(300);
  });
  it('is one message, or all that someone writes', () => {
    const hidden = { messages: [A], people: [B] };
    expect([hides(hidden, { id: A, pubkey: A }), hides(hidden, { id: B, pubkey: B }), hides(hidden, { id: B, pubkey: A })]).toEqual([true, true, false]);
  });
});
