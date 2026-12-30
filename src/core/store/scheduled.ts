import type { NostrEvent } from 'nostr-tools';
import { alone } from './alone';

// Posts that are signed already and go out at a time that the user chose. The background sends them, also while the
// account is locked, so they cannot be encrypted with its key.
export const scheduledKey = (pubkey: string) => `nostru:scheduled:${pubkey}`;
export const SCHEDULED_ALARM = 'scheduled-posts';
export const TOO_LATE = 24 * 3600; // seconds; after that the user decides again
const LOCK = 'nostru:scheduled'; // while a post goes out, nobody else can change the list

export interface Scheduled {
  id: string;         // of the draft that it was made from
  event: NostrEvent;  // its date is the time that was chosen
  tries: number;      // how often no relay took it
  missed?: boolean;   // Chrome was closed for so long that it did not go out
}

export async function getScheduled(pubkey: string): Promise<Scheduled[]> {
  const key = scheduledKey(pubkey);
  return ((await chrome.storage.local.get(key))[key] as Scheduled[] | undefined) ?? [];
}

const save = (pubkey: string, list: Scheduled[]) => (list.length
  ? chrome.storage.local.set({ [scheduledKey(pubkey)]: list })
  : chrome.storage.local.remove(scheduledKey(pubkey)));

export const schedule = (pubkey: string, id: string, event: NostrEvent) => alone(LOCK, async () => {
  const others = (await getScheduled(pubkey)).filter(s => s.id !== id);
  await save(pubkey, [...others, { id, event, tries: 0 }].sort((a, b) => a.event.created_at - b.event.created_at));
});

// Takes a post out of the list. null: it is not there any more, because it went out.
export const unschedule = (pubkey: string, id: string) => alone(LOCK, async () => {
  const list = await getScheduled(pubkey);
  const found = list.find(s => s.id === id) ?? null;
  if (found) await save(pubkey, list.filter(s => s !== found));
  return found;
});

// Wakes the background for the next post. Those that no relay took wait for the regular look every few minutes.
export async function setScheduledAlarm(pubkeys: string[]): Promise<void> {
  const waiting = (await Promise.all(pubkeys.map(getScheduled))).flat().filter(s => !s.missed && s.tries === 0);
  if (waiting.length) await chrome.alarms.create(SCHEDULED_ALARM, { when: Math.min(...waiting.map(s => s.event.created_at)) * 1000 });
  else await chrome.alarms.clear(SCHEDULED_ALARM);
}

export interface Outcome { sent: number; refused: number; missed: number } // refused: for the second time, so not only a slow start

// Sends what is due. `send` says how many relays took it. A post is the same event each time, so that a second try never
// makes a second post.
export async function sendScheduled(pubkeys: string[], send: (pubkey: string, event: NostrEvent) => Promise<number>, clock = () => Math.floor(Date.now() / 1000)): Promise<Outcome> {
  const outcome: Outcome = { sent: 0, refused: 0, missed: 0 };
  for (const pubkey of pubkeys) {
    for (const { id, event } of await getScheduled(pubkey)) {
      if (event.created_at > clock()) continue;
      await alone(LOCK, async () => {
        const list = await getScheduled(pubkey);
        const mine = list.find(s => s.id === id && s.event.id === event.id);
        if (!mine || mine.missed) return;
        const change = (now: Partial<Scheduled>) => save(pubkey, list.map(s => (s === mine ? { ...s, ...now } : s)));
        if (clock() - event.created_at > TOO_LATE) {
          outcome.missed++;
          await change({ missed: true });
        } else if (await send(pubkey, event).catch(() => 0) > 0) {
          outcome.sent++;
          await save(pubkey, list.filter(s => s !== mine));
        } else {
          if (mine.tries === 1) outcome.refused++;
          await change({ tries: mine.tries + 1 });
        }
      });
    }
  }
  return outcome;
}
