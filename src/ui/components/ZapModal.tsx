import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { IconX, IconBolt, IconExternalLink } from '@tabler/icons-react';
import QRCode from 'qrcode';
import { readLive } from '../../core/events/live';
import { staysMinutes } from '../../core/live/boost';
import { useNDK } from '../../core/ndk';
import { useProfile } from '../feed/hooks';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { useWallet } from '../context/WalletContext';
import { fetchInvoice, lnurlOf, resolveLud16 } from '../../core/wallet/lnurl';
import { buildZapRequest } from '../../core/wallet/zap';
import { checkBolt11Amount } from '../../core/wallet/bolt11';
import { isMadeFor, readInvoice } from '../../core/wallet/invoice';
import { NoAnswerError } from '../../core/wallet/nwc';
import { canBeWatched, watchPaid, type Bill } from '../../core/wallet/settled';
import { getSavedRelays, type RelayConfig } from '../../core/store/relays';
import { relaysOf, zapRelays } from '../../core/relays/zap';
import { useAccount } from '../context/AccountContext';
import { Segmented } from './parts';

const RELAYS_WAIT_MS = 2000;
const PRESET_AMOUNTS = [21, 100, 500, 1_000, 5_000];

const SEEN_BY = [['all', 'Everyone'], ['them', 'Only them']] as const;

const LATE_MS = 30_000; // the news of a payment in the last second needs a moment
const LONGEST_MS = 24 * 3600_000;
const LARGE = 10_000; // sats; from here on one click is not enough
const DOUBLE_CLICK_MS = 700;

// Zaps that may have gone out, by post and person. They stay when the window is closed, so that opening it again does
// not ask for a new invoice, which would be a second payment.
const open = new Map<string, { bill: Bill; sats: number }>();

function stillOpen(key: string): { bill: Bill; sats: number } | null {
  const found = open.get(key);
  if (!found) return null;
  if ((readInvoice(found.bill.code)?.expiresAt ?? 0) * 1000 + LATE_MS > Date.now()) return found;
  open.delete(key);
  return null;
}

const PLAIN = (
  <p role="alert" className="text-xs font-medium text-amber-600 dark:text-amber-400">
    This Lightning address takes payments, but not zaps. The money arrives, and nothing shows on Nostr.
  </p>
);

const ODD = (
  <p role="alert" className="text-xs font-medium text-amber-600 dark:text-amber-400">
    The invoice from their Lightning service does not say that it is for this payment. The service may have mixed something up, so the money could go to somebody else.
  </p>
);

// 'unsure': the wallet did not answer, so the zap may have gone out
type ZapState = 'idle' | 'loading' | 'invoice' | 'paid' | 'error' | 'unsure';

// amount: to begin with. to: who gets it, when that is not the author, as in a live that a service carries for somebody
export function ZapModal({ event, to = event.pubkey, amount = 21, onClose }: { event: NDKEvent; to?: string; amount?: number; onClose: () => void }) {
  const { ndk } = useNDK();
  const { session } = useAccount();
  const myPubkey = session.status === 'unlocked' ? session.account.pubkey : null;
  const profile = useProfile(to);
  const { isConnected, payInvoice } = useWallet();
  const key = `${event.id}:${to}`;
  const [before] = useState(() => stillOpen(key));
  const [amountSats, setAmountSats] = useState(before?.sats ?? amount);
  const [comment, setComment] = useState('');
  const [seenBy, setSeenBy] = useState<(typeof SEEN_BY)[number][0]>('all');
  const hidden = seenBy === 'them';
  const [state, setState] = useState<ZapState>(before ? 'unsure' : 'idle');
  const [bill, setBill] = useState<Bill | null>(before?.bill ?? null);
  const invoice = bill?.code ?? null;
  const [errorMsg, setErrorMsg] = useState('');
  const [sure, setSure] = useState(false); // about a large amount
  const askedAt = useRef(0);
  const [odd, setOdd] = useState(false); // the invoice may be for another payment
  useEffect(() => { setSure(false); setOdd(false); }, [amountSats]); // what was said was about another payment
  const [plain, setPlain] = useState(false); // their service takes the money, but writes no receipt, so nobody sees a zap

  const live = useMemo(() => readLive(event), [event]);
  const stays = staysMinutes(amountSats);
  const [qr, setQr] = useState('');
  useEffect(() => {
    if (invoice) QRCode.toDataURL(`lightning:${invoice}`.toUpperCase(), { width: 480, margin: 2 }).then(setQr).catch(() => { /* the link is there too */ });
  }, [invoice]);

  // Paid with another wallet, or with the connected one after all
  useEffect(() => {
    if (!bill || (state !== 'invoice' && state !== 'unsure')) return;
    const stop = watchPaid(ndk, bill, () => { open.delete(key); setState('paid'); });
    const left = (readInvoice(bill.code)?.expiresAt ?? 0) * 1000 - Date.now();
    const timer = setTimeout(() => {
      stop();
      if (state !== 'invoice') return;
      setErrorMsg('This invoice has expired. If you did not pay it, get a new one.');
      setState('error');
    }, Math.min(Math.max(left, 0) + LATE_MS, LONGEST_MS));
    return () => { clearTimeout(timer); stop(); };
  }, [ndk, bill, state, key]);

  const displayName = profile?.displayName ?? profile?.name ?? truncateNpub(encodePubkey(to));
  const lud16 = profile?.lud16 ?? (profile as Record<string, unknown>)?.['lud06'] as string | undefined;

  useEffect(() => setOdd(false), [comment, hidden, lud16]);
  useEffect(() => { setPlain(false); setSure(false); }, [lud16]);
  const nowAt = useRef(lud16); // their address can change while their service is asked
  nowAt.current = lud16;

  // Asked for as soon as the window opens, so that the zap itself does not have to wait
  const theirRelays = useRef<Promise<RelayConfig[]>>(Promise.resolve([]));
  useEffect(() => {
    if (ndk) theirRelays.current = relaysOf(ndk, to);
  }, [ndk, to]);

  // Once the window is closed, nothing new is paid: the user may be zapping again already
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);

  // The same invoice again is safe: it can be paid only once. A new one would be a second payment.
  const pay = useCallback(async (asked: Bill, again = false) => {
    setErrorMsg('');
    setState('loading');
    open.set(key, { bill: asked, sats: amountSats });
    try {
      await payInvoice(asked.code, amountSats * 1000);
      open.delete(key);
      setState('paid');
    } catch (err) {
      const silent = err instanceof NoAnswerError;
      if (!silent && !again) open.delete(key);
      if (!silent || err.words) setErrorMsg(err instanceof Error ? err.message : 'Zap failed');
      // A no to the second try may mean that the first one was paid, so there is no way to a new invoice from here
      if (silent || again) setBill(asked);
      setState(silent || again ? 'unsure' : 'error');
    }
  }, [amountSats, payInvoice, key]);

  const handleZap = useCallback(async () => {
    if (!lud16) { setErrorMsg('Recipient has no Lightning address'); setState('error'); return; }
    if (isConnected && amountSats >= LARGE && !sure) { askedAt.current = Date.now(); setSure(true); return; }
    if (sure && Date.now() - askedAt.current < DOUBLE_CLICK_MS) return; // the second click of the first one
    setState('loading');
    try {
      const lnurlParams = await resolveLud16(lud16, true);
      const amountMsats = amountSats * 1000;

      // Validate amount against LNURL limits before fetching invoice
      if (amountMsats < lnurlParams.minSendable) {
        throw new Error(`Amount too small (min ${lnurlParams.minSendable / 1000} sats)`);
      }
      if (amountMsats > lnurlParams.maxSendable) {
        throw new Error(`Amount too large (max ${lnurlParams.maxSendable / 1000} sats)`);
      }

      const seen = lnurlParams.allowsNostr && !!lnurlParams.nostrPubkey;
      if (!seen) setPlain(true);
      if (!seen && isConnected && !plain) { setState('idle'); return; } // paying is still one click away

      let zapRequestJson: string | undefined;
      let receipt: Bill['receipt'] = null;
      if (lnurlParams.allowsNostr && lnurlParams.nostrPubkey && ndk) {
        const [mine, theirs] = await Promise.all([
          getSavedRelays(myPubkey),
          Promise.race([theirRelays.current, new Promise<RelayConfig[]>(resolve => setTimeout(() => resolve([]), RELAYS_WAIT_MS))]),
        ]);
        // The user's own relays stand in the receipt, for everyone: in a private zap they would say who sent it
        const relays = zapRelays(hidden ? [] : mine, theirs, live?.relays);
        receipt = { to, key: lnurlParams.nostrPubkey, relays };
        zapRequestJson = await buildZapRequest(ndk, {
          recipientPubkey: to,
          lnurl: lnurlOf(lud16),
          amountMsats,
          relayUrls: relays,
          comment: comment || undefined,
          note: event,
          hidden,
        });
      }

      const { code, verify } = await fetchInvoice(lnurlParams.callback, amountMsats, zapRequestJson);

      // Verify the returned invoice amount matches what we requested before paying or showing it
      checkBolt11Amount(code, amountMsats);
      if (!here.current) return;
      if (nowAt.current !== lud16) throw new Error('Their address changed just now. Look at it, and zap again.');
      const strange = !isMadeFor(code, [zapRequestJson, lnurlParams.metadata]);
      setOdd(strange);
      if (strange && isConnected && !odd) { setState('idle'); return; } // as above
      const asked: Bill = { code, verify, receipt };

      if (isConnected) {
        await pay(asked);
      } else {
        setBill(asked);
        setState('invoice');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Zap failed');
      setState('error');
    }
  }, [lud16, amountSats, comment, hidden, ndk, myPubkey, event, to, isConnected, pay, sure, plain, odd, live]);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-zinc-900 rounded-xl w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <div className="flex items-center gap-2">
            <IconBolt size={18} className="text-zap" />
            <span className="font-medium text-sm">Zap {displayName}</span>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors" aria-label="Close">
            <IconX size={18} />
          </button>
        </div>

        {state === 'unsure' && bill ? (
          <div className="space-y-3 px-4 pb-5 pt-2 text-sm">
            <p role="alert" className="font-medium">{errorMsg ? `Your wallet says: ${errorMsg}.` : before && bill === before.bill ? 'You zapped this a moment ago, and your wallet did not say how it went.' : 'Your wallet did not answer in time.'}</p>
            <p className="text-xs leading-relaxed text-zinc-500">The {amountSats.toLocaleString()} sats may have gone out. Look in your wallet first. <strong>Try again</strong> uses the same invoice, which can be paid only once.</p>
            <button type="button" onClick={() => void pay(bill, true)} className="w-full rounded-lg bg-zap py-2.5 text-sm font-medium text-white transition-colors hover:bg-zap/90">Try again</button>
            <button type="button" onClick={onClose} className="w-full rounded-lg bg-zinc-100 py-2 text-sm transition-colors hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700">Close</button>
          </div>
        ) : state === 'paid' ? (
          <div className="px-4 pb-6 pt-4 text-center space-y-2">
            <div className="text-3xl">⚡</div>
            <p className="font-medium text-sm">{plain ? 'Paid!' : 'Zap sent!'}</p>
            <p className="text-xs text-zinc-400">{amountSats} sats to {displayName}</p>
            {hidden && !plain && !before && <p className="text-xs text-zinc-500">Only they see that it is from you.</p>}
            {plain && <p className="text-xs text-zinc-500">It does not show on Nostr: their Lightning address writes no receipts.</p>}
            <button onClick={onClose} className="mt-3 w-full py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-sm transition-colors hover:bg-zinc-200 dark:hover:bg-zinc-700">Close</button>
          </div>
        ) : state === 'invoice' && bill ? (
          <div className="px-4 pb-6 pt-2 space-y-3">
            <p className="text-xs text-zinc-500">No wallet connected. Scan this invoice with your Lightning app, or open it on this computer:</p>
            {plain && PLAIN}
            {odd && ODD}
            {qr && <img src={qr} alt="QR code of the invoice" className="mx-auto w-48 rounded-lg" />}
            <a
              href={`lightning:${bill.code}`}
              className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg bg-zap/10 text-zap text-sm font-medium hover:bg-zap/20 transition-colors"
            >
              <IconExternalLink size={15} />
              Open in wallet ({amountSats} sats)
            </a>
            <button
              onClick={() => { void navigator.clipboard.writeText(bill.code); }}
              className="w-full py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-500 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
            >
              Copy invoice
            </button>
            {canBeWatched(bill) ? (
              <div className="space-y-1 text-center text-xs text-zinc-500">
                <p role="status" className="flex items-center justify-center gap-2">
                  <span className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-zap/30 border-t-zap" /> Waiting for the payment
                </p>
                <p>Their Lightning service tells Nostru, sometimes only after a few minutes. Once you have paid, you can close this window.</p>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-zinc-500">This Lightning address does not tell Nostru when an invoice is paid. Your wallet shows it.</p>
                <button type="button" onClick={onClose} className="w-full rounded-lg bg-zinc-100 py-2 text-sm transition-colors hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700">I have paid</button>
              </div>
            )}
          </div>
        ) : (
          <div className="px-4 pb-4 space-y-3">
            <div className="flex gap-2 flex-wrap">
              {PRESET_AMOUNTS.map(amt => (
                <button
                  key={amt}
                  onClick={() => setAmountSats(amt)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                    amountSats === amt
                      ? 'bg-zap text-white'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                  }`}
                >
                  ⚡ {amt >= 1000 ? `${amt / 1000}k` : amt}
                </button>
              ))}
            </div>
            <input
              type="number"
              min={1}
              value={amountSats}
              onChange={e => setAmountSats(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-zap"
              placeholder="Custom amount (sats)"
            />
            <textarea
              value={comment}
              onChange={e => setComment(e.target.value)}
              maxLength={200}
              rows={2}
              className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-zap resize-none"
              placeholder="Comment (optional)"
            />
            <div className="flex items-center justify-between gap-3 text-xs text-zinc-500">
              <span>Who sees that it is from you</span>
              <Segmented label="Who sees that it is from you" options={SEEN_BY} value={seenBy} onChange={setSeenBy} />
            </div>
            {hidden && <p className="text-xs text-zinc-500">Everyone sees the amount{event.id ? ' and the post' : ''}, but not your name or your comment. {displayName} sees them, in an app that reads private zaps, such as Nostru, Damus or Amethyst.</p>}
            {live?.status === 'live' && <p className="text-xs text-zinc-500">Everyone in the live sees it{hidden ? '' : ', with your comment'}.{stays > 0 ? ` It stays above the chat for ${stays} minutes.` : ' From 1,000 sats it also stays above the chat for a while.'}</p>}
            {plain && PLAIN}
            {odd && ODD}
            {sure && <p role="alert" className="text-xs font-medium text-amber-600 dark:text-amber-400">Zap {amountSats.toLocaleString()} sats to {displayName}? It cannot be taken back.</p>}
            {state === 'error' && (
              <p className="text-xs text-red-500">{errorMsg}</p>
            )}
            <button
              onClick={handleZap}
              disabled={state === 'loading' || !lud16}
              className="w-full py-2.5 rounded-lg bg-zap text-white text-sm font-medium hover:bg-zap/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
            >
              {state === 'loading' ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <IconBolt size={15} />
                  {!isConnected ? 'Get invoice' : sure ? `Yes, zap ${amountSats.toLocaleString()} sats` : plain || odd ? `Pay ${amountSats.toLocaleString()} sats` : `Zap ${amountSats} sats`}
                </>
              )}
            </button>
            {lud16 && <p className="break-all text-center text-xs text-zinc-400">Goes to {lud16}</p>}
            {!lud16 && (
              <p className="text-xs text-zinc-400 text-center">This user has no Lightning address</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
