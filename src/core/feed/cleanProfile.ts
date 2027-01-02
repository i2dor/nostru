import type { NDKUserProfile } from '@nostr-dev-kit/ndk';
import { isNip05 } from '../events/nip05';
import { isPublicHost } from '../relays/safe';

const TURNING = /[\u202a-\u202e\u2066-\u2069]+/g; // signs that turn the text around
const LONGEST_NAME = 100;
const LONGEST_LINE = 500;
const LONGEST_ABOUT = 5000;

const NAMES = ['name', 'displayName', 'display_name'];
const PICTURES = ['picture', 'image', 'banner'];
const TEXTS = ['about', 'bio'];
const LINES = ['nip05', 'lud16', 'lud06', 'website'];

// Only pictures from the internet, over a safe connection
export function pictureAddress(written: string): string | null {
  try {
    const url = new URL(written.trim().replace(/^http:/i, 'https:'));
    return url.protocol === 'https:' && !url.username && !url.password && isPublicHost(url.hostname) && url.href.length <= 2000 ? url.href : null;
  } catch {
    return null;
  }
}

// A profile is written by whoever it is about, and can hold anything. Out of here comes only text, of a length that
// fits on the screen, under the names that Nostru knows.
export function cleanProfile(raw: NDKUserProfile | Record<string, unknown>): NDKUserProfile {
  const out: Record<string, string> = {};
  // An address that is too long is none, and words are cut
  const take = (names: string[], longest: number, cut: boolean, read: (text: string) => string | null) => {
    for (const name of names) {
      const value = (raw as Record<string, unknown>)[name];
      if (typeof value !== 'string' || (value.length > longest && !cut)) continue;
      const good = read(value.length > longest ? `${value.slice(0, longest)}...` : value);
      if (good) out[name] = good;
    }
  };
  // Several lines, or signs that turn the text around, would let a name stand where it does not belong
  take(NAMES, LONGEST_NAME, true, text => text.replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim());
  take(PICTURES, 2000, false, pictureAddress);
  take(TEXTS, LONGEST_ABOUT, true, text => text.replace(TURNING, ' ').trim());
  take(LINES, LONGEST_LINE, false, text => text.replace(TURNING, '').trim());
  if (out.nip05 && !isNip05(out.nip05)) delete out.nip05;
  return out as NDKUserProfile;
}
