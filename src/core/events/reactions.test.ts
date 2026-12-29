import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import type NDK from '@nostr-dev-kit/ndk';

vi.mock('@nostr-dev-kit/ndk');

import { publishLike, publishRepost } from './reactions';

const target = (kind: number, tags: string[][] = []) => ({ id: 'x', pubkey: 'anna', kind, tags, rawEvent: () => ({ id: 'x' }) }) as unknown as NDKEvent;
const sent = () => vi.mocked(NDKEvent).mock.calls[0][1] as unknown as { kind: number; tags: string[][] };

describe('reactions', () => {
  beforeEach(() => {
    vi.mocked(NDKEvent).mockReset();
    vi.mocked(NDKEvent).mockImplementation(function () { return { sign: vi.fn(), publish: vi.fn() } as unknown as NDKEvent; });
  });

  it('reposts a note with kind 6, as every app expects', async () => {
    await publishRepost({} as NDK, target(1));
    expect(sent()).toMatchObject({ kind: 6, tags: [['e', 'x', '', 'mention'], ['p', 'anna']] });
  });

  it('reposts a video with kind 16 and says what it is', async () => {
    await publishRepost({} as NDK, target(34235, [['d', 'trip']]));
    expect(sent().kind).toBe(16);
    expect(sent().tags).toEqual([['e', 'x', '', 'mention'], ['p', 'anna'], ['k', '34235'], ['a', '34235:anna:trip']]);
  });

  it('likes a picture', async () => {
    await publishLike({} as NDK, target(20));
    expect(sent()).toMatchObject({ kind: 7, tags: [['e', 'x'], ['p', 'anna'], ['k', '20']] });
  });
});
