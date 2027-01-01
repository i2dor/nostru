import { describe, expect, it, vi } from 'vitest';
import type { NostrEvent } from 'nostr-tools';
import { askToErase, eraseRequests, rememberEnvelope } from './erase';
import { deliver } from './socket';

vi.mock('./socket', () => ({ deliver: vi.fn(async () => 1) }));
const message = (id: string, from = 'bob', protocol: 'nip17' | 'nip04' = 'nip17', reactions: string[] = []) =>
  ({ id, from, protocol, reactions: reactions.map(r => ({ id: r, emoji: '👍', from: 'bob' })) });

describe('asking relays to delete messages', () => {
  it('names the envelopes, never the messages in them, and of the old kind only one’s own', () => {
    rememberEnvelope('m1', 'w1');
    rememberEnvelope('m1', 'w2');
    rememberEnvelope('r1', 'w3');
    expect(eraseRequests([message('m1', 'bob', 'nip17', ['r1']), message('unknown'), message('o1', 'bob', 'nip04'), message('o2', 'me', 'nip04')], 'me', 9)).toEqual([
      { kind: 5, content: '', tags: [['e', 'w1'], ['e', 'w2'], ['e', 'w3'], ['k', '1059']], created_at: 9 },
      { kind: 5, content: '', tags: [['e', 'o2'], ['k', '4']], created_at: 9 },
    ]);
    expect(eraseRequests([message('o1', 'bob', 'nip04')], 'me')).toEqual([]);
  });

  it('names what the message was before it was edited too', () => {
    rememberEnvelope('e1', 'w4');
    rememberEnvelope('e2', 'w5');
    expect(eraseRequests([{ ...message('e2', 'me'), was: ['e1'] }], 'me')[0].tags).toEqual([['e', 'w5'], ['e', 'w4'], ['k', '1059']]);
  });

  it('cuts a long list', () => {
    const many = Array.from({ length: 301 }, (_, i) => message(`x${i}`, 'me', 'nip04'));
    expect(eraseRequests(many, 'me').map(r => r.tags.length)).toEqual([301, 2]);
  });

  it('says when no relay took a request', async () => {
    const sign = async (e: object) => ({ ...e, id: 'signed' }) as NostrEvent;
    const two = eraseRequests(Array.from({ length: 301 }, (_, i) => message(`x${i}`, 'me', 'nip04')), 'me');
    expect(await askToErase(two, ['wss://a'], sign)).toBe(true);
    vi.mocked(deliver).mockResolvedValueOnce(0);
    expect(await askToErase(two, ['wss://a'], sign)).toBe(false);
  });
});
