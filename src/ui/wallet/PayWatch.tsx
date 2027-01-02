import { useEffect, useMemo, useState } from 'react';
import { IconAlertTriangle } from '@tabler/icons-react';
import { onPublished } from '../../core/events/fetch';
import { getPayPlaces, judge, knowPayPlaces, lightningPlace, listPlaces, payPlacesKey, placeText, type PayPlace } from '../../core/pay/watch';
import { PAY_KIND, payTargets } from '../../core/pay/targets';
import { useProfile } from '../feed/hooks';
import { usePayList } from './usePayTargets';

const SETTLE_MS = 15_000; // the relays answer one after the other, and an old version of the profile can come first

const lightningIn = (content: string): PayPlace[] => {
  try { return lightningPlace((JSON.parse(content) as { lud16?: unknown }).lud16); } catch { return []; }
};

interface Seen { profile: PayPlace[] | null; list: PayPlace[] | null } // null: no relay said anything yet

// Says so when an address where the user gets paid was put on the profile, but not from here
export function PayWatch({ pubkey, onLook }: { pubkey: string; onLook: () => void }) {
  const profile = useProfile(pubkey);
  const list = usePayList(pubkey, true);
  const has = !!profile, lud16 = profile?.lud16;
  const now = useMemo<Seen>(() => ({ profile: has ? lightningPlace(lud16) : null, list: list && listPlaces(list) }), [has, lud16, list]);
  const [known, setKnown] = useState<PayPlace[] | null>(null); // null until it is read

  useEffect(() => {
    let gone = false;
    const load = () => { void getPayPlaces(pubkey).then(found => { if (!gone) setKnown(found); }); };
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if (payPlacesKey(pubkey) in c) load(); };
    load();
    chrome.storage.local.onChanged.addListener(onStored);
    const stop = onPublished((who, kind, event) => {
      if (who === pubkey && (kind === 0 || kind === PAY_KIND)) void knowPayPlaces(pubkey, kind === 0 ? lightningIn(event.content) : listPlaces(payTargets(event.tags)));
    });
    return () => { gone = true; stop(); chrome.storage.local.onChanged.removeListener(onStored); };
  }, [pubkey]);

  const [settled, setSettled] = useState<Seen | null>(null); // what stood there for a while
  useEffect(() => {
    setSettled(null);
    const timer = setTimeout(() => setSettled(now), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [now]);
  const { strange, fresh } = useMemo(() => (known && settled ? judge(known, settled.profile, settled.list) : { strange: [], fresh: [] }), [known, settled]);
  useEffect(() => { if (fresh.length > 0) void knowPayPlaces(pubkey, fresh); }, [pubkey, fresh]);

  if (!known || strange.length === 0) return null;
  const before = known.filter(old => strange.some(place => place.type === old.type)).slice(-3);
  return (
    <div role="alert" data-find-ignore className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-amber-500/40 bg-amber-50 px-4 py-2 text-xs text-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
      <IconAlertTriangle size={16} className="shrink-0 text-amber-600 dark:text-amber-400" />
      <div className="min-w-[12rem] flex-1 space-y-1">
        <p><strong className="font-medium">Where others pay you was changed, and not from here.</strong> If it was not you, somebody else has your key.</p>
        {strange.map(place => <p key={placeText(place)} className="break-all">Now: <span className="font-mono">{placeText(place)}</span></p>)}
        {before.map(place => <p key={placeText(place)} className="break-all text-zinc-500">Before: <span className="font-mono">{placeText(place)}</span></p>)}
      </div>
      <button type="button" onClick={onLook} className="shrink-0 rounded-lg bg-accent px-3 py-1.5 font-medium text-white transition-colors hover:bg-accent/90">See my profile</button>
      <button type="button" onClick={() => void knowPayPlaces(pubkey, strange)} className="shrink-0 text-zinc-500 transition-colors hover:text-zinc-800 dark:hover:text-zinc-200">It was me</button>
    </div>
  );
}
