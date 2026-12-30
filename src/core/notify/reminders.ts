// When Chrome should say that a note waits. Only the times are kept here, never the words of a note, and the pop-up says
// only how many there are: the account may be locked, and others may see the screen.
export const remindersKey = (pubkey: string) => `nostru:reminders:${pubkey}`;
export const REMINDER_ALARM = 'note-reminder';
export const REMINDER_ID = 'reminder-'; // how the ids of these pop-ups start

interface Kept { times: number[]; told: number } // told: up to when Chrome said it

async function read(key: string): Promise<Kept | null> {
  return ((await chrome.storage.local.get(key))[key] as Kept | undefined) ?? null;
}

// The times as they stand in the notes now. The first look tells nothing about what is long past.
export async function keepReminders(pubkey: string, times: number[], now = Math.floor(Date.now() / 1000)): Promise<void> {
  const before = await read(remindersKey(pubkey));
  const sorted = [...new Set(times)].sort((a, b) => a - b);
  if (before ? sorted.join() === before.times.join() : !sorted.length) return;
  await chrome.storage.local.set({ [remindersKey(pubkey)]: { times: sorted, told: before?.told ?? now } });
}

export async function dueReminders(pubkey: string, now = Math.floor(Date.now() / 1000)): Promise<number> {
  return (await read(remindersKey(pubkey)))?.times.filter(at => at <= now).length ?? 0;
}

// Says what is due, once, and sets the alarm for the next one. Runs one after the other, or a pop-up could come twice.
let last: Promise<unknown> = Promise.resolve();
export function tellReminders(pubkeys: string[], tell: (count: number) => void, clock = () => Math.floor(Date.now() / 1000)): Promise<void> {
  const work = last.catch(() => { /* the next one starts anyway */ }).then(async () => {
    const now = clock();
    let count = 0;
    let next = Infinity;
    for (const pubkey of pubkeys) {
      const kept = await read(remindersKey(pubkey));
      if (!kept) continue;
      const due = kept.times.filter(at => at > kept.told && at <= now);
      next = Math.min(next, ...kept.times.filter(at => at > now));
      if (!due.length) continue;
      count += due.length;
      await chrome.storage.local.set({ [remindersKey(pubkey)]: { ...kept, told: now } });
    }
    if (count) tell(count);
    if (next === Infinity) await chrome.alarms.clear(REMINDER_ALARM);
    else await chrome.alarms.create(REMINDER_ALARM, { when: next * 1000 });
  });
  last = work;
  return work;
}
