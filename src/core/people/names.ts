// The names that a profile (kind 0) gives a person
export function namesIn(content: string): string[] {
  try {
    const { name, display_name, displayName, nip05 } = JSON.parse(content) as Record<string, unknown>;
    return [name, display_name, displayName, nip05].filter((n): n is string => typeof n === 'string' && n.trim() !== '');
  } catch {
    return [];
  }
}

export interface Profile { pubkey: string; content: string; created_at?: number }

// Relays keep different versions of a profile; the newest one counts
export function namesOf(profiles: Profile[]): Map<string, string[]> {
  const newest = new Map<string, Profile>();
  for (const profile of profiles) {
    if ((newest.get(profile.pubkey)?.created_at ?? -1) < (profile.created_at ?? 0)) newest.set(profile.pubkey, profile);
  }
  return new Map([...newest].map(([pubkey, { content }]) => [pubkey, namesIn(content)]));
}

export const plain = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();

// Everyone when nothing is typed. Capitals and accents make no difference.
export function peopleCalled(text: string, people: string[], names: Map<string, string[]>): string[] {
  const wanted = plain(text).replace(/^@/, '');
  return wanted ? people.filter(pubkey => names.get(pubkey)?.some(name => plain(name).includes(wanted))) : people;
}

// The same, and also by the beginning of their npub or hex key
export function calledOrKeyed(text: string, people: string[], names: Map<string, string[]>, npubOf: (pubkey: string) => string): string[] {
  const key = text.trim().toLowerCase().replace(/^nostr:/, '');
  const called = new Set(peopleCalled(text, people, names));
  return people.filter(pubkey => called.has(pubkey) || (key.length >= 5 && (npubOf(pubkey).startsWith(key) || pubkey.startsWith(key))));
}
