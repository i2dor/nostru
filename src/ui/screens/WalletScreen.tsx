import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  IconUnlink, IconBolt, IconScan, IconExternalLink,
  IconAlertTriangle, IconLoader2, IconBroadcast, IconChevronDown, IconChevronUp,
} from '@tabler/icons-react';
import { NDKSubscriptionCacheUsage } from '@nostr-dev-kit/ndk';
import { useWallet } from '../context/WalletContext';
import { useNDK } from '../../core/ndk';
import { useAccount } from '../context/AccountContext';
import { Box, BUTTON, Button, Count, FIELD, ROW, Row } from '../components/parts';
import { ScreenHead } from '../components/ScreenHead';
import { InfoTip } from '../components/InfoTip';
import { CopyButton } from '../components/CopyButton';
import { PaymentAddress } from '../wallet/PaymentAddress';
import { useSpKeys } from '../wallet/useSpKeys';
import { blockBefore, dayOf, newestBlock, scanParts, startOfSearch } from '../../core/sp/scanRange';
import { isSegwitAddress } from '../../core/sp/address';
import { checkSweep } from '../../core/sp/tx';
import { reach } from '../../core/access';
import { getShowMovedPayments, setShowMovedPayments } from '../../core/store/settings';
import { DEFAULT_INDEX_SERVER, helperStatus, type HelperStatus } from '../../core/sp/helper';

// ── NWC Wallet ────────────────────────────────────────────────────────────

function NwcSection() {
  const { nwcUri, balance, isConnected, connect, disconnect } = useWallet();
  const [input, setInput] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [late, setLate] = useState(false); // the wallet had time to answer
  useEffect(() => {
    setLate(false);
    const timer = setTimeout(() => setLate(true), 8000);
    return () => clearTimeout(timer);
  }, [nwcUri]);
  const [error, setError] = useState('');

  const handleConnect = async () => {
    if (!input.trim()) return;
    setConnecting(true);
    setError('');
    try {
      await connect(input.trim());
      setInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection failed');
    } finally {
      setConnecting(false);
    }
  };

  if (isConnected) {
    return (
      <Box title="Connected wallet" className="shrink-0">
        <Row className="py-5 text-center">
          <IconBolt size={28} className="mx-auto text-zap" />
          <p className="private mt-1 text-3xl font-semibold tabular-nums">
            {balance === null ? '-' : balance.toLocaleString()}
          </p>
          <p className="text-xs text-zinc-400">sats</p>
        </Row>
        <Row className="space-y-2">
          <p className="break-all font-mono text-xs text-zinc-500">{nwcUri ? nwcUri.slice(0, 48) + '...' : ''}</p>
          <Button onClick={() => void disconnect()} className="!text-red-500 dark:!text-red-400"><IconUnlink size={14} /> Disconnect wallet</Button>
        </Row>
      </Box>
    );
  }

  return (
    <Box title="Connect a wallet" className="shrink-0">
      {nwcUri && !connecting && late && (
        <Row className="space-y-2">
          <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">Your wallet from before does not answer now. Nostru tries again when you open it.</p>
          <Button onClick={() => void disconnect()} className="!text-red-500 dark:!text-red-400"><IconUnlink size={14} /> Disconnect wallet</Button>
        </Row>
      )}
      <Row className="space-y-2">
        <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          Paste a NWC connection string to enable one-click zaps. Your wallet stays in control of
          funds - Nostru only sends invoices.
        </p>
        <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          Whoever has the string can spend from the wallet, so give it a small budget there, such as what you zap in a month.
        </p>
        <textarea
          value={input}
          onChange={e => setInput(e.target.value)}
          rows={3}
          className={`${FIELD} resize-none font-mono`}
          placeholder="nostr+walletconnect://..."
          aria-label="NWC connection string"
          spellCheck={false}
          autoComplete="off"
        />
        {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
        <Button look="main" onClick={() => void handleConnect()} disabled={!input.trim() || connecting}>{connecting ? 'Connecting...' : 'Connect'}</Button>
        <p className="text-xs text-zinc-400">
          Get a connection string from{' '}
          <span className="font-medium text-zinc-500">Alby, Mutiny, or any NWC-compatible wallet</span>.
        </p>
      </Row>
    </Box>
  );
}

// ── Silent Payments ───────────────────────────────────────────────────────

interface SpUtxo {
  txid: string;
  vout: number;
  value: number;
  x_only_pubkey: string;
  k: number;
  block_height: number;
  shared_secret: string;
  spent?: boolean; // already moved, only when the search was asked for those too
}

const MOST_FEE = 2000; // sat/vB

interface SweepResult {
  to: string;
  rawTx: string;
  feeSats: number;
  amountSats: number;
}

function sendToBackground(msg: Record<string, unknown>): Promise<{ result?: unknown; error?: string }> {
  return new Promise(resolve => chrome.runtime.sendMessage(msg, resolve));
}

// The whole transaction ID, with ways to copy it and to look at the transaction
function TxLinks({ txid, explorer }: { txid: string; explorer: string }) {
  const base = explorer.trim().replace(/\/+$/, '') || 'https://mempool.space';
  return (
    <div className="flex flex-wrap gap-2">
      <CopyButton text={txid} label="Copy transaction ID" />
      {base.startsWith('https://') && (
        <a
          href={`${base}/tx/${txid}`}
          target="_blank"
          rel="noopener noreferrer"
          className={`${BUTTON} shrink-0`}
        >
          <IconExternalLink size={13} /> Open in explorer
        </a>
      )}
    </div>
  );
}

const LINES = 'divide-y divide-zinc-200 dark:divide-zinc-800';
const outputOf = (u: SpUtxo) => `${u.txid}:${u.vout}`;

function PaymentRow({ payment, explorer, moved = false, taken, onTake }: { payment: SpUtxo; explorer: string; moved?: boolean; taken?: boolean; onTake?: () => void }) {
  return (
    <li className={`space-y-1.5 text-xs ${ROW}`}>
      <div className="flex items-center justify-between gap-2">
        {onTake && <input type="checkbox" checked={taken} onChange={onTake} aria-label="Move this payment" title="Move this payment" className="accent-accent" />}
        <span className="flex-1 text-zinc-500">{payment.block_height ? `Block ${payment.block_height}` : 'Not in a block yet'}, output {payment.vout}</span>
        <span className={`private tabular-nums font-medium ${moved ? 'text-zinc-500' : 'text-zinc-700 dark:text-zinc-300'}`}>{payment.value.toLocaleString()} sats</span>
      </div>
      <p className="font-mono text-zinc-500 break-all select-all">{payment.txid}</p>
      <TxLinks txid={payment.txid} explorer={explorer} />
    </li>
  );
}

function SpSection() {
  const { ndk } = useNDK();
  const { session } = useAccount();

  const [status, setStatus] = useState<HelperStatus>('checking');
  const [open, setOpen] = useState(false);

  const [server, setServer] = useState(DEFAULT_INDEX_SERVER);
  const [birthday, setBirthday] = useState('');
  const [found, setFound] = useState(''); // the block that "Find it for me" filled in, for the address chosen then
  const [tip, setTip] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanErr, setScanErr] = useState('');
  const [progress, setProgress] = useState('');
  const stopScan = useRef(false);
  const [txid, setTxid] = useState('');
  const [scanningTx, setScanningTx] = useState(false);
  const [scanTxErr, setScanTxErr] = useState('');
  const [explorer, setExplorer] = useState('https://mempool.space');
  const ownExplorer = explorer.trim().replace(/\/+$/, '') || 'https://mempool.space';
  const [scanningEsplora, setScanningEsplora] = useState(false);
  const [scanEsploraErr, setScanEsploraErr] = useState('');
  const [nothingIn, setNothingIn] = useState<'' | 'tx' | 'esplora'>('');
  const [discovering, setDiscovering] = useState(false);
  const [discoverErr, setDiscoverErr] = useState('');
  const [utxos, setUtxos] = useState<SpUtxo[]>([]);
  const [out, setOut] = useState<string[]>([]); // payments that stay where they are
  const chosen = useMemo(() => utxos.filter(u => !out.includes(outputOf(u))), [utxos, out]);
  const [moved, setMoved] = useState<SpUtxo[]>([]);
  const [showMoved, setShowMoved] = useState(false);
  useEffect(() => { getShowMovedPayments().then(setShowMoved).catch(() => { /* stays off */ }); }, []);

  const [dest, setDest] = useState('');
  const [feeRate, setFeeRate] = useState('5');
  const [sweeping, setSweeping] = useState(false);
  const [sweepErr, setSweepErr] = useState('');
  const [sweepResult, setSweepResult] = useState<SweepResult | null>(null);
  const [broadcasting, setBroadcasting] = useState(false);
  const [broadcastResult, setBroadcastResult] = useState('');

  const pubkey = session.status === 'unlocked' ? session.account.pubkey : '';
  const sp = useSpKeys();
  const [checkOld, setCheckOld] = useState(false);
  const [sourceId, setSourceId] = useState('');
  const source = sp?.sources.find(s => s.id === sourceId) ?? sp?.sources[0];
  const paymentMode = source?.mode;
  const paymentIndex = source?.index;
  const since = source?.since;
  const currentKey = `${sp?.key ?? ''} ${sp?.watched?.scanPriv ?? ''}`;
  const watched = paymentMode === 'watched'; // the key that spends is in another wallet
  useEffect(() => { stopScan.current = true; setUtxos([]); setMoved([]); setSweepResult(null); setProgress(''); setNothingIn(''); setBirthday(b => (b === found ? '' : b)); }, [currentKey]); // the list of keys has moved
  const canScan = !!sp && sp.sources.length > 0 && (sp.settings.on || checkOld);
  const busy = scanning || scanningTx || scanningEsplora || sweeping;

  const extensionId = chrome.runtime.id;
  const needsInstall = status === 'not-installed' || status === 'outdated';
  const installCmd = `python3 install.py --extension-id=${extensionId}`;

  const checkHelper = useCallback(() => {
    setStatus('checking');
    sendToBackground({ type: 'sp:identify' }).then(res => setStatus(helperStatus(res))).catch(() => setStatus('not-installed'));
  }, []);
  useEffect(checkHelper, [checkHelper]);

  // In parts, so that the whole range is covered and what was found shows on the way
  const handleScan = useCallback(async () => {
    setScanErr('');
    setProgress('');
    setNothingIn('');
    setUtxos([]);
    setMoved([]);
    setSweepResult(null);
    let from = parseInt(birthday, 10);
    if (!(from > 0) && (birthday || !since)) {
      setScanErr(`${birthday ? '' : 'Nostru does not know when this address was made. '}Fill in the birthday height, or press "Find it for me".`);
      return;
    }
    stopScan.current = false;
    setScanning(true);
    if (!birthday && since) {
      try { from = await blockBefore(startOfSearch(since), ownExplorer); } catch (e) {
        setScanErr(e instanceof Error ? e.message : 'Scan failed');
        setScanning(false);
        return;
      }
    }
    let next = from;
    let reached = from;
    let count = 0;
    let movedCount = 0;
    try {
      const to = tip ? parseInt(tip, 10) : await newestBlock(ownExplorer);
      if (to < from) throw new Error(`The tip height (${to}) is lower than the birthday height (${from}).`);
      for (const [birthdayHeight, tipHeight] of scanParts(from, to)) {
        if (stopScan.current) { setProgress(`Stopped. Searched up to block ${birthdayHeight - 1} of ${to}.`); return; }
        next = birthdayHeight;
        setProgress(`Searching blocks ${birthdayHeight} to ${tipHeight} of ${to}...`);
        const res = await sendToBackground({ type: 'sp:scan', server, birthdayHeight, tipHeight, includeMoved: showMoved, explorer: explorer.trim() || undefined, paymentMode, paymentIndex });
        const data = res?.result as { status: string; utxos?: SpUtxo[]; error?: string; tip?: number } | undefined;
        if (res?.error || data?.status !== 'ok') throw new Error(res?.error ?? data?.error ?? 'Unexpected answer from the helper program');
        const found = (data.utxos ?? []).filter(u => !u.spent);
        const gone = (data.utxos ?? []).filter(u => u.spent);
        if (found.length > 0) setUtxos(old => [...old, ...found]);
        if (gone.length > 0) setMoved(old => [...old, ...gone]);
        count += found.length;
        movedCount += gone.length;
        reached = data.tip ?? tipHeight;
      }
      const nothing = !showMoved ? ' No money waits there. Payments that you already moved are not shown.'
        : movedCount ? ' No money waits there. The payments below were already moved.' : ' No payment there.';
      // The search reads blocks, so it cannot see a payment that still waits for one
      const waiting = tip ? '' : ' A new payment shows after its first confirmation. To see it sooner, use Check tx with its transaction ID.';
      setProgress(`Searched up to block ${reached}.${count ? '' : nothing + waiting}`);
    } catch (e) {
      setProgress(next > from ? `Searched up to block ${next - 1}. To go on, use ${next} as the birthday height.` : '');
      setScanErr(e instanceof Error ? e.message : 'Scan failed');
    } finally {
      setScanning(false);
    }
  }, [server, explorer, ownExplorer, birthday, since, tip, showMoved, paymentMode, paymentIndex]);

  const handleScanTx = useCallback(async () => {
    setScanTxErr('');
    setProgress('');
    setNothingIn('');
    setUtxos([]);
    setMoved([]);
    setSweepResult(null);
    setScanningTx(true);
    try {
      const res = await sendToBackground({ type: 'sp:scan_tx', txid: txid.trim(), paymentMode, paymentIndex });
      if (res?.error) { setScanTxErr(res.error); return; }
      const data = res?.result as { status: string; utxos?: SpUtxo[]; error?: string };
      if (data?.status === 'ok') { setUtxos(data.utxos ?? []); if (!data.utxos?.length) setNothingIn('tx'); }
      else setScanTxErr(data?.error ?? 'Unexpected answer from the helper program');
    } catch (e) {
      setScanTxErr(e instanceof Error ? e.message : 'Scan failed');
    } finally {
      setScanningTx(false);
    }
  }, [txid, paymentMode, paymentIndex]);

  const handleScanEsplora = useCallback(async () => {
    setScanEsploraErr('');
    setProgress('');
    setNothingIn('');
    setUtxos([]);
    setMoved([]);
    setSweepResult(null);
    setScanningEsplora(true);
    try {
      const res = await sendToBackground({
        type:           'sp:scan_esplora',
        explorer:       ownExplorer,
        birthdayHeight: birthday ? parseInt(birthday, 10) : 0,
        tipHeight:      tip      ? parseInt(tip, 10)      : 0,
        paymentMode,
        paymentIndex,
      });
      if (res?.error) { setScanEsploraErr(res.error); return; }
      const data = res?.result as { status: string; utxos?: SpUtxo[]; error?: string };
      if (data?.status === 'ok') { setUtxos(data.utxos ?? []); if (!data.utxos?.length) setNothingIn('esplora'); }
      else setScanEsploraErr(data?.error ?? 'Unexpected answer from the helper program');
    } catch (e) {
      setScanEsploraErr(e instanceof Error ? e.message : 'Scan failed');
    } finally {
      setScanningEsplora(false);
    }
  }, [ownExplorer, birthday, tip, paymentMode, paymentIndex]);


  const handleDiscover = useCallback(async () => {
    if (!ndk || !pubkey) return;

    setDiscovering(true);
    setDiscoverErr('');
    try {
      let start = since && startOfSearch(since);
      if (!start) {
        // Fetch up to 500 recent events from relays; take the oldest timestamp
        // as an approximation of when this npub first appeared.
        const events = await ndk.fetchEvents(
          { authors: [pubkey], limit: 500 },
          { cacheUsage: NDKSubscriptionCacheUsage.ONLY_RELAY },
        );
        if (!events.size) throw new Error('No events found on connected relays');

        const oldestTs = [...events].reduce(
          (min, ev) => Math.min(min, ev.created_at ?? Infinity),
          Infinity,
        );
        if (!isFinite(oldestTs)) throw new Error('Could not read event timestamps');
        // Apply a 1-week safety margin: npub may have been shared before first event.
        start = oldestTs - 7 * 24 * 3600;
      }
      const height = String(await blockBefore(start, ownExplorer));
      setBirthday(height);
      setFound(height);
    } catch (e) {
      setDiscoverErr(e instanceof Error ? e.message : 'Discovery failed');
    } finally {
      setDiscovering(false);
    }
  }, [ndk, pubkey, since, ownExplorer]);

  const handleSweep = useCallback(async () => {
    if (!dest.trim() || chosen.length === 0) return;
    setSweepErr('');
    if (!isSegwitAddress(dest)) { setSweepErr('This is not an address that starts with bc1 and is complete. Copy it again.'); return; }
    const rate = Math.max(1, parseInt(feeRate, 10) || 5);
    if (rate > MOST_FEE) { setSweepErr(`${rate.toLocaleString()} sat/vB is more than anyone had to pay so far. Look at the fee rate again.`); return; }
    setSweepResult(null);
    setBroadcastResult('');
    setSweeping(true);
    try {
      const res = await sendToBackground({
        type:         'sp:sweep',
        utxos:        chosen,
        destination:  dest.trim(),
        feeRate:      rate,
        paymentMode,
        paymentIndex,
      });
      if (res?.error) { setSweepErr(res.error); return; }
      const data = res?.result as { status: string; raw_tx: string };
      if (data?.status === 'ok') {
        setSweepResult({ to: dest.trim(), rawTx: data.raw_tx, ...checkSweep(data.raw_tx, dest, chosen, rate) });
      } else {
        setSweepErr('Unexpected answer from the helper program');
      }
    } catch (e) {
      setSweepErr(e instanceof Error ? e.message : 'Sweep failed');
    } finally {
      setSweeping(false);
    }
  }, [chosen, dest, feeRate, paymentMode, paymentIndex]);

  const handleBroadcast = useCallback(async () => {
    if (!sweepResult) return;
    setBroadcasting(true);
    setBroadcastResult('');
    try {
      const res = await reach(`${ownExplorer}/api/tx`, {
        method: 'POST',
        body: sweepResult.rawTx,
      });
      const text = await res.text();
      if (res.ok) {
        setBroadcastResult(`Broadcast OK: txid ${text.trim()}`);
      } else {
        const missing = /missingorspent|missing-inputs|missing or spent/i.test(text) && chosen.length > 1;
        setBroadcastResult(`Error: ${text.trim().slice(0, 500)}${missing ? '. One of the payments was already moved, or never existed: the list comes from the index server. Untick them one by one and build it again.' : ''}`);
      }
    } catch (e) {
      setBroadcastResult(e instanceof Error ? e.message : 'Broadcast failed');
    } finally {
      setBroadcasting(false);
    }
  }, [sweepResult, ownExplorer, chosen.length]);

  // What was built goes to the address of that moment, so another address or fee needs a new transaction
  useEffect(() => { setSweepResult(null); setBroadcastResult(''); }, [dest, feeRate, out]);

  const totalSats = utxos.reduce((s, u) => s + u.value, 0);
  const chosenSats = chosen.reduce((s, u) => s + u.value, 0);

  return (
    <Box className="shrink-0">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
        className={`flex w-full items-center gap-3 bg-zinc-50 text-left transition-colors hover:bg-zinc-100 dark:bg-zinc-900 dark:hover:bg-zinc-800/60 ${ROW}`}>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
            Silent Payments
            {status === 'checking' && <IconLoader2 size={13} className="animate-spin text-zinc-400" />}
            {needsInstall && <IconAlertTriangle size={13} className="text-amber-400" />}
            {status === 'ready' && utxos.length > 0 && <Count n={utxos.length} />}
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            One Bitcoin address that you can give to everyone. Each payment lands on a different address on the blockchain, so nobody can see what you received.
          </span>
        </span>
        {open ? <IconChevronUp size={14} className="shrink-0 text-zinc-400" /> : <IconChevronDown size={14} className="shrink-0 text-zinc-400" />}
      </button>

      {open && (
        <>
          {sp && <Row><PaymentAddress pubkey={pubkey} sp={sp} /></Row>}
          {sp && !sp.settings.on && sp.ownKeys && (
            <Row>
              <button type="button" onClick={() => setCheckOld(c => !c)} className="text-xs text-accent hover:underline">
                {checkOld ? 'Close' : 'Look for payments to an older address'}
              </button>
            </Row>
          )}
          {canScan && needsInstall && (
            <Row className="space-y-3 bg-amber-50 dark:bg-amber-900/20">
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                {status === 'outdated'
                  ? 'The helper program on this computer is an older version, which cannot search for payments or move the money. Put the new one over it, in three steps:'
                  : 'To find payments, Nostru needs a small helper program on this computer. Chrome alone cannot search the blockchain. Install it once, in three steps:'}
              </p>
              <ol className="text-xs text-zinc-600 dark:text-zinc-400 space-y-1 list-decimal list-inside">
                <li>
                  {status === 'outdated' ? 'Open the Terminal and update the code you have:' : 'Open the Terminal and get the code:'}{' '}
                  <code className="font-mono text-[10px] bg-zinc-100 dark:bg-zinc-800 px-1 rounded">
                    {status === 'outdated' ? 'git -C nostru pull' : 'git clone https://github.com/i2dor/nostru'}
                  </code>
                </li>
                <li>
                  Go to the folder of the helper:{' '}
                  <code className="font-mono text-[10px] bg-zinc-100 dark:bg-zinc-800 px-1 rounded">
                    cd nostru/tools/nostru-sp
                  </code>
                </li>
                <li>
                  Copy this line, paste it in the Terminal and press Enter:
                </li>
              </ol>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-[10px] font-mono bg-zinc-100 dark:bg-zinc-800 px-2 py-1.5 rounded break-all">
                  {installCmd}
                </code>
                <CopyButton text={installCmd} />
              </div>
              <p className="text-xs text-zinc-500">
                Extension ID:{' '}
                <code className="font-mono text-[10px]">{extensionId}</code>
              </p>
              <Button onClick={checkHelper}>I installed it, check again</Button>
            </Row>
          )}

          {canScan && status === 'ready' && (
            <>
              <Row className="space-y-3">
                <label className="block text-xs text-zinc-400">
                  Look for payments to
                  <select
                    value={source?.id}
                    disabled={busy}
                    onChange={e => {
                      setSourceId(e.target.value);
                      if (birthday === found) setBirthday(''); // it was for the other address
                      setProgress('');
                      setNothingIn('');
                      // what was found belongs to the other address and only its key can spend it
                      setUtxos([]);
                      setMoved([]);
                      setSweepResult(null);
                      setBroadcastResult('');
                    }}
                    className={`${FIELD} mt-1 text-zinc-700 dark:bg-zinc-950 dark:text-zinc-300`}
                  >
                    {sp?.sources.map(s => <option key={s.id} value={s.id}>{s.label}: {s.address.slice(0, 14)}...{s.address.slice(-6)}</option>)}
                  </select>
                </label>
                <div className="space-y-2">
                  <label htmlFor="sp-server" className="block text-xs text-zinc-400">SP index server</label>
                  <input
                    id="sp-server"
                    type="url"
                    value={server}
                    onChange={e => setServer(e.target.value)}
                    className={`${FIELD} font-mono`}
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="sp-esplora" className="block text-xs text-zinc-400">Esplora endpoint <span className="text-zinc-400 font-normal">(max 20 blocks, no index needed)</span></label>
                  <input
                    id="sp-esplora"
                    type="url"
                    value={explorer}
                    onChange={e => setExplorer(e.target.value)}
                    className={`${FIELD} font-mono`}
                  />
                </div>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className="flex items-center gap-1 text-xs text-zinc-400 mb-1">Birthday height <InfoTip text="The block where the search starts. Too early only takes longer; too late misses payments." /></label>
                    <input
                      type="number"
                      value={birthday}
                      onChange={e => setBirthday(e.target.value)}
                      placeholder={since ? 'automatic' : 'e.g. 840000'}
                      className={FIELD}
                    />
                    <button
                      onClick={() => void handleDiscover()}
                      disabled={discovering || !ndk || session.status !== 'unlocked'}
                      className="mt-1 text-xs text-accent hover:underline disabled:opacity-40 flex items-center gap-1"
                    >
                      {discovering
                        ? <><IconLoader2 size={10} className="animate-spin" />Discovering...</>
                        : 'Find it for me'}
                    </button>
                    {!birthday && since && <p className="text-xs text-zinc-500 mt-0.5">Empty: the search starts on {dayOf(startOfSearch(since))}, a day before this address was made.</p>}
                    {birthday && birthday === found && !since && <p className="text-xs text-zinc-500 mt-0.5">A guess from your posts. If you gave this address to someone earlier, start earlier.</p>}
                    {discoverErr && <p className="text-xs text-red-500 mt-0.5">{discoverErr}</p>}
                  </div>
                  <div className="flex-1">
                    <label className="flex items-center gap-1 text-xs text-zinc-400 mb-1">Tip height (opt) <InfoTip text="The block where the search ends. Leave it empty to search up to the newest block." /></label>
                    <input
                      type="number"
                      value={tip}
                      onChange={e => setTip(e.target.value)}
                      placeholder="current"
                      className={FIELD}
                    />
                  </div>
                </div>
                <label className="flex items-start gap-2 text-xs text-zinc-500">
                  <input
                    type="checkbox"
                    checked={showMoved}
                    disabled={busy}
                    onChange={e => { setShowMoved(e.target.checked); void setShowMovedPayments(e.target.checked); }}
                    className="mt-0.5 accent-accent"
                  />
                  Also show payments that you already moved. The search takes longer.
                </label>
                <Button look="main" onClick={() => void handleScan()} disabled={busy} className="w-full">
                  {scanning
                    ? <><IconLoader2 size={14} className="animate-spin" /> Scanning...</>
                    : <><IconScan size={14} /> Scan for payments</>}
                </Button>
                {(progress || scanning) && (
                  <div className="flex items-center justify-between gap-3 text-xs text-zinc-500">
                    <span>{progress || 'Starting...'}</span>
                    {scanning && <button type="button" onClick={() => { stopScan.current = true; }} className="shrink-0 text-accent hover:underline">Stop</button>}
                  </div>
                )}
                {scanErr && <p className="text-xs text-red-500">{scanErr}</p>}
                <Button onClick={() => void handleScanEsplora()} disabled={busy} className="w-full">
                  {scanningEsplora
                    ? <><IconLoader2 size={14} className="animate-spin" /> Scanning blocks...</>
                    : <><IconScan size={14} /> Scan via Esplora</>}
                </Button>
                {scanEsploraErr && <p className="text-xs text-red-500">{scanEsploraErr}</p>}
                {nothingIn === 'esplora' && <p className="text-xs text-zinc-500">These blocks hold no payment to the address chosen above.</p>}
              </Row>

              <Row className="space-y-2">
                <label htmlFor="sp-tx" className="block text-xs text-zinc-400">Or scan a specific transaction</label>
                <div className="flex gap-2">
                  <input
                    id="sp-tx"
                    type="text"
                    value={txid}
                    onChange={e => setTxid(e.target.value)}
                    placeholder="txid (64 hex chars)"
                    className={`${FIELD} min-w-0 flex-1 font-mono`}
                  />
                  <Button onClick={() => void handleScanTx()} disabled={busy || !txid.trim()} className="shrink-0">
                    {scanningTx
                      ? <><IconLoader2 size={12} className="animate-spin" /> Checking...</>
                      : <><IconScan size={12} /> Check tx</>}
                  </Button>
                </div>
                {scanTxErr && <p className="text-xs text-red-500">{scanTxErr}</p>}
                {nothingIn === 'tx' && <p className="text-xs text-zinc-500">This transaction holds no payment to the address chosen above.</p>}
              </Row>

              {moved.length > 0 && (
                <div className={LINES}>
                  <p className={`${ROW} bg-zinc-50 text-xs font-medium text-zinc-500 dark:bg-zinc-900`}>
                    Already moved: {moved.length} payment{moved.length !== 1 ? 's' : ''} - total <span className="private">{moved.reduce((s, u) => s + u.value, 0).toLocaleString()} sats</span>
                  </p>
                  <ul className={LINES}>
                    {moved.map(u => <PaymentRow key={`${u.txid}:${u.vout}`} payment={u} explorer={explorer} moved />)}
                  </ul>
                </div>
              )}

              {utxos.length > 0 && (
                <div className={LINES}>
                  <div className={`${ROW} space-y-1 bg-zinc-50 dark:bg-zinc-900`}>
                    <p className="text-xs font-medium text-zinc-500">
                      Found {utxos.length} UTXO{utxos.length !== 1 ? 's' : ''} - total{' '}
                      <span className="private text-zinc-700 dark:text-zinc-300">{totalSats.toLocaleString()} sats</span>
                    </p>
                    <p className="text-xs text-zinc-400">This comes from the servers above. The money is certain once it is in your own wallet.</p>
                  </div>
                  <ul className={LINES}>
                    {utxos.map(u => (
                      <PaymentRow key={outputOf(u)} payment={u} explorer={explorer} taken={!out.includes(outputOf(u))}
                        onTake={!watched && utxos.length > 1 ? () => setOut(list => (list.includes(outputOf(u)) ? list.filter(o => o !== outputOf(u)) : [...list, outputOf(u)])) : undefined} />
                    ))}
                  </ul>

                  {watched && (
                    <p className={`${ROW} text-xs leading-relaxed text-zinc-500`}>
                      Spend this money in your other wallet. Its key is not in Nostru, so nobody can move the money from this browser.
                    </p>
                  )}
                  {!watched && <Row className="space-y-2">
                    <p className="text-xs font-medium text-zinc-500">{chosen.length === utxos.length ? 'Sweep all to address' : <>Sweep {chosen.length} of {utxos.length} payments, <span className="private">{chosenSats.toLocaleString()} sats</span>, to address</>}</p>
                    {chosen.length > 1 && <p className="text-xs text-zinc-500">All {chosen.length} payments go into one transaction. Everyone can then see on the blockchain that they belong to the same person.</p>}
                    <input
                      type="text"
                      value={dest}
                      onChange={e => setDest(e.target.value)}
                      placeholder="bc1... (an address in your own wallet)"
                      aria-label="Address in your own wallet"
                      className={`${FIELD} font-mono`}
                    />
                    <div className="flex items-center gap-2">
                      <label htmlFor="sp-fee" className="text-xs text-zinc-400 shrink-0">Fee rate (sat/vB)</label>
                      <input
                        id="sp-fee"
                        type="number"
                        value={feeRate}
                        onChange={e => setFeeRate(e.target.value)}
                        min="1"
                        className={`${FIELD} !w-20`}
                      />
                    </div>
                    <Button onClick={() => void handleSweep()} disabled={busy || !dest.trim() || chosen.length === 0} className="w-full">
                      {sweeping
                        ? <><IconLoader2 size={14} className="animate-spin" /> Building TX...</>
                        : 'Build sweep transaction'}
                    </Button>
                    {sweepErr && <p className="text-xs text-red-500">{sweepErr}</p>}
                  </Row>}

                  {sweepResult && (
                    <Row className="space-y-2 bg-zinc-50 dark:bg-zinc-900">
                      <div className="text-xs">
                        <span className="text-zinc-500">To</span>
                        <p className="select-all break-all font-mono text-zinc-700 dark:text-zinc-300">{sweepResult.to}</p>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-zinc-500">Amount</span>
                        <span className="private font-medium tabular-nums">{sweepResult.amountSats.toLocaleString()} sats</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-zinc-500">Fee</span>
                        <span className="private tabular-nums text-zinc-400">{sweepResult.feeSats.toLocaleString()} sats</span>
                      </div>
                      {sweepResult.feeSats * 10 > sweepResult.amountSats && <p className="text-xs font-medium text-amber-600 dark:text-amber-400">The fee is more than a tenth of what arrives. Look at the fee rate again.</p>}
                      <p className="text-xs text-zinc-500"><strong>Broadcast</strong> sends it. It cannot be taken back.</p>
                      <div className="flex gap-2 pt-1">
                        <CopyButton text={sweepResult.rawTx} label="Copy raw TX" />
                        <Button look="main" onClick={() => void handleBroadcast()} disabled={broadcasting}>
                          {broadcasting
                            ? <IconLoader2 size={12} className="animate-spin" />
                            : <IconBroadcast size={12} />}
                          Broadcast
                        </Button>
                      </div>
                      {broadcastResult && (
                        <p className={`text-xs break-all ${broadcastResult.startsWith('Broadcast OK') ? 'text-green-600 dark:text-green-400' : 'text-red-500'}`}>
                          {broadcastResult}
                        </p>
                      )}
                      {/^Broadcast OK: txid [0-9a-f]{64}$/.test(broadcastResult) && <TxLinks txid={broadcastResult.slice(-64)} explorer={ownExplorer} />}
                    </Row>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}
    </Box>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────

export function WalletScreen() {
  const { session } = useAccount();
  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <ScreenHead title="Wallet">Zaps and Bitcoin. Your money stays in your own wallets.</ScreenHead>
      <div className="space-y-3 p-3">
        <NwcSection />
        <SpSection key={session.status === 'unlocked' ? session.account.pubkey : ''} />
      </div>
    </div>
  );
}
