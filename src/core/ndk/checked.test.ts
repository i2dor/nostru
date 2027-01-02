import { describe, expect, it, vi } from 'vitest';
import type NDK from '@nostr-dev-kit/ndk';
import { finalizeEvent, generateSecretKey, type NostrEvent } from 'nostr-tools';
import { checkAll, eventCheck } from './checked';

const signed = (content: string, key = generateSecretKey()) =>
  JSON.parse(JSON.stringify(finalizeEvent({ kind: 0, content, tags: [['d', 'x']], created_at: 1000 }, key))) as NostrEvent;

describe('what relays send', () => {
  it('is taken only when it is whole and signed', () => {
    const isTrue = eventCheck();
    const event = signed('true');
    expect(isTrue(event)).toBe(true);
    for (const wrong of [{ ...event, sig: signed('other').sig }, { ...event, tags: [['d', 5]] }, { ...event, tags: [[]] }, { ...event, tags: 'd' }, { ...event, created_at: '1000' }, { ...event, content: undefined }, null, 'x']) {
      expect(isTrue(wrong)).toBe(false);
    }
  });

  it('cannot borrow the number of an event that was true', () => {
    const isTrue = eventCheck();
    const event = signed('true');
    expect(isTrue(event)).toBe(true);
    expect(isTrue({ ...event, content: 'forged' })).toBe(false);
    expect(isTrue({ ...event, pubkey: signed('x').pubkey })).toBe(false);
    expect(isTrue({ ...signed('forged'), id: event.id })).toBe(false);
  });

  it('cannot spoil the true copy that comes from another relay', () => {
    const isTrue = eventCheck();
    const event = signed('true');
    expect(isTrue({ ...event, sig: '0'.repeat(128) })).toBe(false);
    expect(isTrue(event)).toBe(true);
  });

  it('reaches NDK only after that, apart from what the user just published', () => {
    const got = vi.fn();
    const ndk = checkAll({ subManager: { dispatchEvent: got } } as unknown as NDK);
    const { dispatchEvent } = ndk.subManager as unknown as { dispatchEvent: (event: unknown, relay: unknown, own?: boolean) => void };
    const event = signed('true');
    dispatchEvent({ ...event, content: 'forged' }, {});
    expect(got).not.toHaveBeenCalled();
    dispatchEvent(event, {});
    dispatchEvent({ own: 1 }, undefined, true);
    expect(got).toHaveBeenCalledTimes(2);
  });
});
