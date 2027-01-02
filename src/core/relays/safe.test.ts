import { describe, expect, it } from 'vitest';
import { fileKind } from '../events/files';
import { safeUrl } from '../events/media';
import { pictureAddress } from '../feed/cleanProfile';
import { isPublicHost, safeRelay } from './safe';

const HOME = ['localhost', '127.0.0.1', '10.0.0.1', '192.168.1.1', '[::1]', 'router', 'printer.local', 'nas.lan', 'box.home', 'a.home.arpa', 'x.internal', 'localhost.', '2130706433'];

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
    }
  });
});
