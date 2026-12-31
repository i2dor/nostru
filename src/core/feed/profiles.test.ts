import { describe, expect, it, vi } from 'vitest';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import { recordPublished } from '../events/fetch';
import { knownProfile, takeProfile, watchProfile } from './profiles';

const version = (pubkey: string, at: number, content: string, id = 'b') => new NDKEvent(undefined, { kind: 0, pubkey, created_at: at, content, tags: [], id, sig: '' });

describe('profiles', () => {
  it('shows the first version at once and only a newer one after it', () => {
    const tell = vi.fn();
    const stop = watchProfile('one', tell);
    expect(knownProfile('one')).toBeNull();
    expect(takeProfile(version('one', 10, '{"name":"old","picture":"https://a.test/1.png"}'))).toBe(true);
    expect(knownProfile('one')).toMatchObject({ name: 'old', picture: 'https://a.test/1.png' });
    expect(takeProfile(version('one', 20, '{"name":"new"}'))).toBe(true);
    expect(takeProfile(version('one', 15, '{"name":"late"}'))).toBe(false);
    expect(takeProfile(version('one', 20, '{"name":"new"}'))).toBe(false);
    expect(knownProfile('one')?.name).toBe('new');
    expect(tell).toHaveBeenCalledTimes(2);
    stop();
    takeProfile(version('one', 30, '{"name":"newest"}'));
    expect(tell).toHaveBeenCalledTimes(2);
  });

  it('gives the same object until something changes', () => {
    takeProfile(version('two', 10, '{"name":"two"}'));
    expect(knownProfile('two')).toBe(knownProfile('two'));
  });

  it('ignores a profile that can not be read', () => {
    expect(takeProfile(version('three', 10, 'not json'))).toBe(false);
    expect(takeProfile(version('three', 10, 'null'))).toBe(false);
    expect(knownProfile('three')).toBeNull();
  });

  it('takes what this device just published', () => {
    recordPublished('four', 0, version('four', 10, '{"name":"mine"}'));
    recordPublished('four', 3, version('four', 20, ''));
    expect(knownProfile('four')?.name).toBe('mine');
  });
});
