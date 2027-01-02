import { describe, expect, it } from 'vitest';
import { fileKind } from '../events/files';
import { safeUrl } from '../events/media';
import { pictureAddress } from '../feed/cleanProfile';
import { gifAddress } from '../store/gifs';
import { readShared } from '../dm/shared';
import { checkPlace, isPublicHost, publicAddress, safeRelay } from './safe';

const HOME = ['localhost', '127.0.0.1', '10.0.0.1', '192.168.1.1', '[::1]', 'router', 'printer.local', 'nas.lan', 'box.home', 'a.home.arpa', 'x.internal', 'localhost.', '2130706433', 'wiki.corp', 'git.intranet'];

describe('isPublicHost', () => {
  it('knows names on the internet from places at home', () => {
    for (const host of ['a.test', 'nos.lol', 'xn--80ak6aa92e.xn--p1ai', 'sub.domain.co.uk']) expect(isPublicHost(host), host).toBe(true);
    for (const host of HOME) expect(isPublicHost(host), host).toBe(false);
  });

  it('holds for pictures, files and relays that somebody else names', () => {
    for (const host of HOME) {
      expect(safeUrl(`https://${host}/a.png`), host).toBeNull();
      expect(fileKind(`https://${host}/a.png`), host).toBeNull();
      expect(pictureAddress(`https://${host}/a.png`), host).toBeNull();
      expect(safeRelay(`wss://${host}`), host).toBeNull();
      expect(gifAddress(`https://${host}/a.gif`), host).toBeNull();
      expect(readShared(`https://${host}/a.png`).items, host).toEqual([]);
    }
    for (const who of ['me@', ':secret@', 'me:secret@']) {
      expect(publicAddress(`https://${who}a.test/a.png`)).toBeNull();
      expect(fileKind(`https://${who}a.test/a.png`)).toBeNull();
      expect(pictureAddress(`https://${who}a.test/a.png`)).toBeNull();
      expect(safeRelay(`wss://${who}a.test`)).toBeNull();
    }
  });

  it('does not use an answer that came out of the home network in the end', () => {
    const answer = (url: string, redirected = true) => ({ url, redirected }) as Response;
    expect(() => checkPlace(answer('https://192.168.1.1/'))).toThrow('not on the internet');
    expect(() => checkPlace(answer('http://a.test/'))).toThrow();
    expect(checkPlace(answer('https://cdn.a.test/x')).url).toBe('https://cdn.a.test/x');
    expect(checkPlace(answer('', false)).url).toBe('');
  });
});
