import { describe, expect, it } from 'vitest';
import { cleanProfile } from './cleanProfile';

describe('a profile', () => {
  it('stays as its owner wrote it when it is an ordinary one', () => {
    const profile = { name: 'ana', displayName: 'Ana 🌿', picture: 'https://a.test/me.jpg', about: 'One\nTwo', nip05: 'ana@a.test', lud16: 'ana@pay.test', website: 'a.test' };
    expect(cleanProfile(profile)).toEqual(profile);
  });

  it('holds only text, whatever was sent', () => {
    expect(cleanProfile({ name: 5, displayName: { a: 1 }, picture: ['https://a.test/me.jpg'], about: null, lud16: true, nip05: 1, toString: 'x', other: 'y' })).toEqual({});
  });

  it('cannot fill the screen or stand elsewhere', () => {
    const clean = cleanProfile({ name: `a\n\n\u202eb${'x'.repeat(5000)}`, about: 'y'.repeat(50_000), lud16: 'z'.repeat(5000) });
    expect(clean.name).toMatch(/^a bx+\.\.\.$/);
    expect(clean.name!.length).toBeLessThan(110);
    expect(clean.about!.length).toBeLessThan(5010);
    expect(clean.lud16).toBeUndefined();
  });

  it('shows pictures from the internet only, and addresses with one @', () => {
    expect(cleanProfile({ picture: 'http://a.test/me.jpg' }).picture).toBe('https://a.test/me.jpg');
    for (const picture of ['javascript:alert(1)', 'data:image/png;base64,AA', 'chrome-extension://x/y.png', 'me.jpg', 'https://u:p@a.test/x.png']) expect(cleanProfile({ picture }).picture).toBeUndefined();
    expect(cleanProfile({ nip05: '_@evil.test@nostru.test' }).nip05).toBeUndefined();
  });
});
