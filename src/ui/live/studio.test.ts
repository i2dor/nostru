import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { published, sign, host } = vi.hoisted(() => ({
  published: [] as { tags: string[][] }[],
  sign: vi.fn(),
  host: { close: vi.fn(), retrack: vi.fn(async () => {}), sendAway: vi.fn() },
}));
vi.mock('react', () => ({ useSyncExternalStore: (_watch: unknown, get: () => unknown) => get() }));
vi.mock('nostr-tools', () => ({ generateSecretKey: () => new Uint8Array(32).fill(5), getPublicKey: () => 'cc'.repeat(32) }));
vi.mock('../../core/events/live', () => ({
  ownLive: ({ id, room, relays }: { id: string; room: string; relays: string[] }, status: string) =>
    ({ kind: 30311, content: '', tags: [['d', id], ['status', status], ['webrtc', room], ['relays', ...relays]] }),
}));
vi.mock('../../core/events/publish', () => ({ signPost: sign, sendTo: async (_ndk: unknown, event: { publish: () => Promise<void> }) => event.publish() }));
vi.mock('../../core/events/fetch', () => ({ onPublished: vi.fn(() => () => {}) }));
vi.mock('../../core/live/host', () => ({ LiveHost: vi.fn(function () { return host; }) }));
vi.mock('../../core/feed/wot', () => ({ cleanPubkeys: (list: string[]) => list }));
vi.mock('../../core/store/blocks', () => ({ getBlocks: async () => [] }));
vi.mock('../../core/store/mutes', () => ({ getMutes: async () => ['muted'] }));
vi.mock('../../core/store/relays', () => ({ getSavedRelays: async () => [{ url: 'wss://one.test', read: true, write: true }, { url: 'wss://reads.test', read: true, write: false }] }));
vi.mock('../../core/relays/others', () => ({ plain: (url: string) => url }));

import type NDK from '@nostr-dev-kit/ndk';
import { LiveHost } from '../../core/live/host';
import { endLive, goLive, leaveStudio, lendAccount, switchMicrophone, takePicture, useStudio } from './studio';

const ME = 'aa'.repeat(32);
let local: Record<string, unknown> = {};
let session: Record<string, unknown> = {};
const area = (get: () => Record<string, unknown>) => ({
  get: vi.fn(async (key: string) => ({ [key]: get()[key] })),
  set: vi.fn(async (what: object) => { Object.assign(get(), what); }),
  remove: vi.fn(async (key: string) => { delete get()[key]; }),
});
const track = () => ({ stop: vi.fn(), addEventListener: vi.fn(), enabled: true, readyState: 'live' });
const camera = track();
const microphone = track();

let away = () => {};
beforeEach(() => {
  vi.useFakeTimers();
  local = {};
  session = {};
  published.length = 0;
  vi.clearAllMocks();
  sign.mockImplementation(async (_ndk: unknown, post: { kind: number; content: string; tags: string[][] }) => {
    const event = { ...post, pubkey: ME, created_at: 1, rawEvent: () => ({ tags: post.tags }), publish: async () => { published.push(post); } };
    return event;
  });
  vi.stubGlobal('chrome', { storage: { local: area(() => local), session: area(() => session) } });
  vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  vi.stubGlobal('navigator', { mediaDevices: {
    getUserMedia: vi.fn(async (what: { video?: unknown }) => ({ getVideoTracks: () => (what.video ? [camera] : []), getAudioTracks: () => [microphone] })),
  } });
  vi.stubGlobal('MediaStream', class { constructor(public tracks: unknown[]) {} });
  away = lendAccount({} as NDK, ME);
});
afterEach(async () => {
  await endLive();
  leaveStudio();
  away();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('going live', () => {
  it('announces the live, lets in who is followed and not muted, and says when it is over', async () => {
    await takePicture('camera');
    await switchMicrophone(true);
    expect(useStudio()).toMatchObject({ picture: 'camera', microphone: true, onAir: null });
    const steps: string[] = [];
    await goLive('Hi', ['friend', 'muted'], step => steps.push(step));
    expect(steps).toEqual(['signing', 'sending']);
    expect(published[0].tags).toContainEqual(['status', 'live']);
    expect(published[0].tags.find(t => t[0] === 'relays')!.slice(1, 3)).toEqual(['wss://one.test', 'wss://relay.primal.net']);
    expect(Object.keys(local)).toEqual([`nostru:onAir:${ME}`]);
    const { mayWatch } = vi.mocked(LiveHost).mock.calls[0][0];
    expect(await Promise.all(['friend', 'muted', 'stranger', ME].map(mayWatch))).toEqual([true, false, false, true]);
    leaveStudio(); // another screen of Nostru: the live goes on
    expect(camera.stop).not.toHaveBeenCalled();
    await endLive();
    expect([camera.stop, microphone.stop, host.close].map(f => f.mock.calls.length)).toEqual([1, 1, 1]);
    expect(published[1].tags).toContainEqual(['status', 'ended']);
    expect([local, session, useStudio().onAir]).toEqual([{}, {}, null]);
  });

  it('says again that it goes on, but not while Nostru is locked', async () => {
    await takePicture('camera');
    await goLive('Hi', ['friend']);
    away();
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(published).toHaveLength(1);
    away = lendAccount({} as NDK, ME);
    await vi.advanceTimersByTimeAsync(0);
    expect(published).toHaveLength(2);
    away();
    away = lendAccount({} as NDK, 'bb'.repeat(32)); // another account
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(published).toHaveLength(2);
  });

  it('turns the camera off at once when it ends while locked, and keeps a note of it', async () => {
    await takePicture('camera');
    await goLive('Hi', ['friend']);
    away();
    await endLive();
    expect(camera.stop).toHaveBeenCalled();
    expect(published).toHaveLength(1);
    expect(Object.keys(local)).toEqual([`nostru:onAir:${ME}`]);
    expect(useStudio().onAir).toBeNull();
  });

  it('does not begin when the user left while the announcement waited for a signature', async () => {
    let answer = () => {};
    const signed = sign.getMockImplementation()!;
    sign.mockImplementationOnce(async (...args: unknown[]) => { await new Promise<void>(resolve => { answer = resolve; }); return signed(...args); });
    const starting = goLive('Hi', ['friend']);
    await vi.advanceTimersByTimeAsync(0);
    leaveStudio();
    answer();
    await expect(starting).rejects.toThrow('not started');
    expect(published).toHaveLength(0);
    expect(useStudio().onAir).toBeNull();
  });

  it('is not live when the announcement was not signed', async () => {
    await takePicture('camera');
    sign.mockRejectedValueOnce(new Error('no'));
    await expect(goLive('Hi', ['friend'])).rejects.toThrow('no');
    expect(useStudio()).toMatchObject({ onAir: null, picture: 'camera' });
    expect(LiveHost).not.toHaveBeenCalled();
    leaveStudio();
    expect(camera.stop).toHaveBeenCalled();
  });
});
