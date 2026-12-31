import { afterEach, describe, expect, it, vi } from 'vitest';
import { npubEncode } from 'nostr-tools/nip19';
import { whoIs } from './who';

const ANA = 'ab'.repeat(32);
const answer = (body: unknown, ok = true) => {
  const ask = vi.fn(async (_url: string, _init?: unknown) => ({ ok, json: async () => body }));
  vi.stubGlobal('fetch', ask);
  return ask;
};
afterEach(() => { vi.unstubAllGlobals(); });

describe('whoIs', () => {
  it('reads keys without asking anyone', async () => {
    const ask = answer({});
    expect(await whoIs(ANA.toUpperCase())).toBe(ANA);
    expect(await whoIs(npubEncode(ANA))).toBe(ANA);
    await expect(whoIs('npub1nothing')).rejects.toThrow('not a valid key');
    expect(ask).not.toHaveBeenCalled();
  });

  it('asks nostru.net about a plain name, and another domain about its own', async () => {
    const ask = answer({ names: { ana: ANA } });
    expect(await whoIs('Ana')).toBe(ANA);
    expect(ask.mock.calls[0][0]).toBe('https://nostru.net/.well-known/nostr.json?name=ana');
    expect(await whoIs('ana@nostr.example')).toBe(ANA);
    expect(ask.mock.calls[1][0]).toBe('https://nostr.example/.well-known/nostr.json?name=ana');
  });

  it('says why it does not know somebody', async () => {
    answer({ names: { ana: 'short' } });
    await expect(whoIs('ana')).rejects.toThrow('nobody at nostru.net has this name');
    await expect(whoIs('constructor')).rejects.toThrow('nobody at nostru.net has this name');
    answer({}, false);
    await expect(whoIs('dan')).rejects.toThrow('nostru.net does not answer');
    await expect(whoIs('ana@localhost')).rejects.toThrow('not a name');
    await expect(whoIs('a/b')).rejects.toThrow('not a name');
  });
});
