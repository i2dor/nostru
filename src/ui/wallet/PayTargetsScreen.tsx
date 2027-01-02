import { useEffect, useState } from 'react';
import { useNDK } from '../../core/ndk';
import { publishPayList, UncertainRelaysError } from '../../core/events/lists';
import { fetchNip352Address } from '../../core/events/nip352';
import { cleanAddress, PAY_TYPES, payName, payProblem, type PayTarget } from '../../core/pay/targets';
import { CopyButton } from '../components/CopyButton';
import { Box, Button, FIELD, Row } from '../components/parts';
import { ScreenHead } from '../components/ScreenHead';
import { useProfile } from '../feed/hooks';
import { useOwnPayTargets } from './usePayTargets';

const quiet = 'text-xs leading-relaxed text-zinc-500 dark:text-zinc-400';
const OFFERED = Object.entries(PAY_TYPES);

// Where others can pay the user, for every Nostr app that shows it
export function PayTargetsScreen({ pubkey }: { pubkey: string }) {
  const { ndk } = useNDK();
  const { targets, retry } = useOwnPayTargets(pubkey);
  const profile = useProfile(pubkey);
  const [silent, setSilent] = useState<string | null>(null); // on the profile the way Nostru puts it there
  const [type, setType] = useState('bitcoin');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!ndk) return;
    let gone = false;
    fetchNip352Address(ndk, pubkey).then(address => { if (!gone) setSilent(address); }).catch(() => { /* then it is not offered */ });
    return () => { gone = true; };
  }, [ndk, pubkey]);

  const change = async (op: 'add' | 'remove', target: PayTarget): Promise<boolean> => {
    if (!ndk || busy) return false;
    setBusy(true);
    setError('');
    try {
      await publishPayList(ndk, op, target.type, target.address);
      return true;
    } catch (e) {
      setError(e instanceof UncertainRelaysError
        ? `Not enough relays answered (${e.responded}/${e.total}). Nothing was changed. Try again in a moment.`
        : 'It could not be changed. Try again in a moment.');
      return false;
    } finally {
      setBusy(false);
    }
  };
  const head = <ScreenHead title="Ways to pay you">They stand on your profile, for everyone, also in other Nostr apps that show them.</ScreenHead>;
  if (targets === null || targets === 'unsure') {
    return (
      <div className="flex h-full flex-col">
        {head}
        <p className="px-4 py-10 text-center text-sm text-zinc-400">
          {targets === null ? 'Looking for your list...' : <>Too few relays answered, so Nostru does not know your list. <button type="button" onClick={retry} className="text-accent hover:underline">Try again</button></>}
        </p>
      </div>
    );
  }

  const have = (other: string, address: string) => targets.some(t => t.type === other && t.address === address);
  const lightning = profile?.lud16?.trim().toLowerCase();
  const known: PayTarget[] = [
    ...(lightning && PAY_TYPES.lightning.fits(lightning) && !have('lightning', lightning) ? [{ type: 'lightning', address: lightning }] : []),
    ...(silent && PAY_TYPES.bip352.fits(silent) && !have('bip352', silent) ? [{ type: 'bip352', address: silent }] : []),
  ];
  const address = cleanAddress(type, text);
  const problem = text.trim() ? payProblem(type, address, targets) : '';
  const add = async () => { if (!problem && address && await change('add', { type, address })) setText(''); };
  const line = (target: PayTarget, side: JSX.Element) => (
    <Row key={`${target.type} ${target.address}`} className="flex items-center gap-2">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{payName(target.type)}</span>
        <span title={target.address} className="block truncate font-mono text-xs text-zinc-500">{target.address}</span>
      </span>
      {side}
    </Row>
  );

  return (
    <div className="flex h-full flex-col">
      {head}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
        <Box title="On your profile">
          {targets.length === 0 && <Row className={quiet}>Nothing yet. Your Lightning address and your Silent Payments address have places of their own, which Nostru shows anyway. Other apps may look only here.</Row>}
          {targets.map(target => line(target, <>
            <CopyButton text={target.address} address />
            <Button onClick={() => void change('remove', target)} disabled={busy} aria-label={`Remove ${payName(target.type)}`} className="!text-red-500 dark:!text-red-400">Remove</Button>
          </>))}
        </Box>
        {known.length > 0 && (
          <Box title="You have these already">
            {known.map(target => line(target, <Button onClick={() => void change('add', target)} disabled={busy} aria-label={`Add ${payName(target.type)}`}>Add</Button>))}
            <Row className={quiet}>Add them, and more apps find them.</Row>
          </Box>
        )}
        <Box title="Add another one">
          <Row className="space-y-2.5">
            <label className="block space-y-1 text-xs text-zinc-500">
              <span>What kind</span>
              <select value={type} onChange={e => { setType(e.target.value); setError(''); }} className={`${FIELD} dark:bg-zinc-950`}>
                {OFFERED.map(([id, { name }]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label className="block space-y-1 text-xs text-zinc-500">
              <span>Address</span>
              <input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) void add(); }}
                placeholder={PAY_TYPES[type].like} autoComplete="off" spellCheck={false} className={`${FIELD} font-mono`} />
            </label>
            {problem && <p role="alert" className="text-xs text-red-500">{problem}</p>}
            {!problem && address !== text.trim() && address && <p className={`${quiet} break-all`}>It goes out as <span className="font-mono">{address}</span></p>}
            {type === 'bitcoin' && (
              <p className={quiet}>Everyone can then see every payment to this address, and how much is there. A Silent Payments address does not show that: you can turn it on in Wallet.</p>
            )}
            {type === 'bip353' && <p className={quiet}>A Bitcoin address that reads like an email (BIP-353). Some wallets give you one. It is not the same as a Lightning address: if yours is one, choose Lightning.</p>}
            {PAY_TYPES[type].page && <p className={quiet}>It can tell everyone your real name.</p>}
            <Button look="main" onClick={() => void add()} disabled={busy || !ndk || !address || !!problem}>{busy ? 'One moment...' : 'Put on my profile'}</Button>
          </Row>
        </Box>
      </div>
    </div>
  );
}
