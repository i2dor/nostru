import { useEffect, useRef, useState } from 'react';
import { onAskForNotes, takeAskForNotes } from '../../core/clip/goNotes';
import { dueReminders, remindersKey } from '../../core/notify/reminders';

const LOOK_MS = 30_000;

// How many notes have a reminder that is due
export function useDueReminders(pubkey: string): number {
  const [due, setDue] = useState(0);
  useEffect(() => {
    let gone = false;
    const look = () => { void dueReminders(pubkey).then(count => { if (!gone) setDue(count); }); };
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (remindersKey(pubkey) in c) look(); };
    look();
    const timer = setInterval(look, LOOK_MS);
    chrome.storage.local.onChanged.addListener(onStored);
    return () => { gone = true; clearInterval(timer); chrome.storage.local.onChanged.removeListener(onStored); };
  }, [pubkey]);
  return due;
}

// Someone clicked the pop-up of a reminder
export function useAskForNotes(open: () => void): void {
  const go = useRef(open);
  go.current = open;
  useEffect(() => {
    const look = () => { void takeAskForNotes().then(asked => { if (asked) go.current(); }); };
    look();
    return onAskForNotes(look);
  }, []);
}

// The time now, for what shows as due without a click
export function useMinute(): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), LOOK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}
