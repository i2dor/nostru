import { alone } from '../store/alone';
import { payName, type PayTarget } from './targets';

// The addresses where others pay the user, as Nostru knows them from this computer. Whoever has the key, such as another
// app that got it, can put an address of their own on the profile, and nobody would notice until the money is missing.
export const payPlacesKey = (pubkey: string) => `nostru:payPlaces:${pubkey}`;
const MOST = 100;

export interface PayPlace { type: string; address: string }
const same = (a: PayPlace, b: PayPlace) => a.type === b.type && a.address === b.address;

// Where an address stands. Kept with the addresses once it was looked at, so that the first look is no alarm.
const SEEN = { profile: { type: 'seen', address: 'profile' }, list: { type: 'seen', address: 'list' } };

export const lightningPlace = (lud16: unknown): PayPlace[] => (typeof lud16 === 'string' && lud16.trim() ? [{ type: 'lightning', address: lud16.trim().toLowerCase() }] : []);
export const listPlaces = (targets: PayTarget[]): PayPlace[] => targets.map(({ type, address }) => ({ type, address }));

export async function getPayPlaces(pubkey: string): Promise<PayPlace[]> {
  const saved = (await chrome.storage.local.get(payPlacesKey(pubkey)))[payPlacesKey(pubkey)] as PayPlace[] | undefined;
  return Array.isArray(saved) ? saved : [];
}

export const knowPayPlaces = (pubkey: string, places: PayPlace[]): Promise<void> => alone('nostru:payPlaces', async () => {
  const before = await getPayPlaces(pubkey);
  const fresh = places.filter(place => !before.some(other => same(other, place)));
  if (fresh.length === 0) return;
  await chrome.storage.local.set({ [payPlacesKey(pubkey)]: [...before, ...fresh].slice(-MOST) });
});

// What the relays say now. null: they did not say. strange: put there from somewhere else. fresh: to be known from now on,
// since Nostru had not looked there before. What is gone is no danger.
export function judge(known: PayPlace[], profile: PayPlace[] | null, list: PayPlace[] | null): { strange: PayPlace[]; fresh: PayPlace[] } {
  const strange: PayPlace[] = [], fresh: PayPlace[] = [];
  for (const [mark, places] of [[SEEN.profile, profile], [SEEN.list, list]] as const) {
    if (!places) continue;
    if (!known.some(other => same(other, mark))) { fresh.push(mark, ...places); continue; }
    for (const place of places) if (![...known, ...strange].some(other => same(other, place))) strange.push(place);
  }
  return { strange: strange.filter(place => !fresh.some(other => same(other, place))), fresh };
}

export const placeText = ({ type, address }: PayPlace): string => `${payName(type)}: ${address}`;
