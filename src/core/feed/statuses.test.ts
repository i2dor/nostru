import { describe, expect, it, vi } from 'vitest';
import { isNear, knownStatuses, setNear, takeStatus, watchStatuses } from './statuses';

const said = (pubkey: string, content: string, created_at: number, sort = 'general', id = 'b') => ({ id, pubkey, kind: 30315, content, created_at, tags: [['d', sort]] });

describe('statuses', () => {
  it('keeps the newest of each sort, whatever comes first', () => {
    const tell = vi.fn();
    const stop = watchStatuses('ann', tell);
    takeStatus(said('ann', 'new', 20));
    takeStatus(said('ann', 'old', 10));
    takeStatus(said('ann', 'a song', 15, 'music'));
    expect(knownStatuses('ann')).toMatchObject({ general: { text: 'new' }, music: { text: 'a song' } });
    expect(tell).toHaveBeenCalledTimes(2);
    takeStatus(said('ann', 'same second', 20, 'general', 'a'));
    expect(knownStatuses('ann')?.general?.text).toBe('same second');
    stop();
  });

  it('does not bring back one that was taken away', () => {
    takeStatus(said('bob', '', 20));
    takeStatus(said('bob', 'older', 10));
    expect(knownStatuses('bob')?.general?.text).toBe('');
  });

  it('gives the same object until something changes', () => {
    takeStatus(said('cleo', 'x', 10));
    expect(knownStatuses('cleo')).toBe(knownStatuses('cleo'));
  });

  it('knows whose stand under names, and tells when that changes', () => {
    const tell = vi.fn();
    const stop = watchStatuses('dan', tell);
    setNear(['dan']);
    expect([isNear('dan'), isNear('eve')]).toEqual([true, false]);
    setNear([]);
    expect(isNear('dan')).toBe(false);
    expect(tell).toHaveBeenCalledTimes(2);
    stop();
  });
});
