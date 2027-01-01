import { useEffect, useState, type ReactNode } from 'react';
import { NDKRelayStatus } from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { DEFAULT_RELAYS } from '../../core/ndk/config';
import { checkMessageRelays } from '../../core/dm/check';
import { MAX_OWN_RELAYS, firstPicks, safeRelay } from '../../core/dm/relays';
import type { Answer } from '../../core/dm/socket';
import { publishMessageRelays, UncertainRelaysError } from '../../core/events/lists';
import { getSavedRelays } from '../../core/store/relays';
import { useAccount } from '../context/AccountContext';
import { Box, Button, Row } from '../components/parts';
import { ScreenHead } from '../components/ScreenHead';
import { useOwnMessageRelays } from './hooks';

const shortName = (url: string) => url.replace(/^wss:\/\//, '').replace(/\/$/, '');
const SAYS: Record<Answer, string> = { taken: 'takes messages', refused: 'refuses messages', silent: 'does not answer' };

// Without a public list of message relays, nobody can send the user a private message of the new kind.
// It is published only when the user presses the button. On the screen of the messages it is also the top, which says where they arrive.
export function MessageRelaysBox({ onlyWhenMissing = false }: { onlyWhenMissing?: boolean }) {
  const { ndk } = useNDK();
  const { session } = useAccount();
  const pubkey = session.status === 'unlocked' ? session.account.pubkey : null;
  const { list, retry } = useOwnMessageRelays();
  const [editing, setEditing] = useState(false);
  const [choices, setChoices] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [answers, setAnswers] = useState<Map<string, Answer>>(new Map());

  const open = editing || list === 'none';

  useEffect(() => {
    if (!open || !ndk) return;
    let gone = false;
    void getSavedRelays(pubkey).then(saved => {
      if (gone) return;
      const now = Array.isArray(list) ? list : [];
      const mine = saved.map(r => safeRelay(r.url)).filter(url => url !== null);
      const up = new Set([...ndk.pool.relays.values()].filter(r => r.status >= NDKRelayStatus.CONNECTED).map(r => safeRelay(r.url)));
      setChoices([...new Set([...now, ...mine, ...DEFAULT_RELAYS.map(safeRelay).filter(url => url !== null)])]);
      setPicked(now.length ? now.slice(0, MAX_OWN_RELAYS) : firstPicks(mine, up));
    });
    return () => { gone = true; };
  }, [open, ndk, list, pubkey]);

  if (onlyWhenMissing && list !== 'none') return null;

  const head = (line: ReactNode) => !onlyWhenMissing && <ScreenHead title="Private messages">{line}</ScreenHead>;

  if (!list) return head('Looking for the relays where you receive private messages...');

  if (list === 'uncertain') {
    return head(<>
      Nostru could not find out where you receive private messages: too few relays answered.{' '}
      <button type="button" onClick={retry} className="text-accent hover:underline">Try again</button>
    </>);
  }

  // Gives each relay an envelope as a stranger would, and says which ones did not take it
  const check = async (urls: string[]): Promise<string[]> => {
    if (!pubkey) return [];
    const said = await checkMessageRelays(urls, pubkey);
    setAnswers(before => new Map([...before, ...said]));
    return urls.filter(url => said.get(url) !== 'taken');
  };

  if (!open) {
    const mine = list as string[];
    const told = mine.every(url => answers.has(url));
    const good = mine.filter(url => answers.get(url) === 'taken').length;
    return (
      <>
        {head(<>
          You receive messages at {mine.map(shortName).join(', ')}.{' '}
          <button type="button" onClick={() => setEditing(true)} className="text-accent hover:underline">Change</button>{' '}
          <button type="button" disabled={busy} className="text-accent hover:underline disabled:opacity-40"
            onClick={() => { setBusy(true); void check(mine).finally(() => setBusy(false)); }}>
            {busy ? 'Checking...' : 'Check them'}
          </button>
        </>)}
        {told && !busy && (
          <p role="status" className={`shrink-0 border-b border-zinc-100 px-4 py-2 text-xs dark:border-zinc-800 ${good ? 'text-zinc-400' : 'text-red-500'}`}>
            {mine.map(url => `${shortName(url)} ${SAYS[answers.get(url)!]}`).join(', ')}.{' '}
            {good === 0 && 'Private messages cannot reach you now. Press Change and choose other relays.'}
          </p>
        )}
      </>
    );
  }

  const publish = async () => {
    if (!ndk || busy) return;
    setBusy(true);
    setError('');
    try {
      // A relay that the user ticks again after this answer stays: it may know people that Nostru cannot tell apart
      const bad = await check(picked.filter(url => !answers.has(url)));
      if (bad.length) {
        setPicked(p => p.filter(url => !bad.includes(url)));
        setError(`${bad.map(shortName).join(', ')} did not take a message for you, so nobody could write to you there. Nothing was published yet. Look at the ticks, then press Publish the list again.`);
        return;
      }
      await publishMessageRelays(ndk, picked);
      setEditing(false);
    } catch (err) {
      setError(err instanceof UncertainRelaysError
        ? `Not enough relays answered (${err.responded}/${err.total}). Nothing was published. Settings, Relays and servers shows which ones are not connected.`
        : 'No relay took the list. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {head('Only you and the people you write to can read them.')}
      <Box className="m-3 shrink-0" title={list === 'none' ? 'Let people write to you privately' : 'Where you receive messages'}>
        <Row className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          {list === 'none' && 'You have no list of message relays yet, so other apps cannot send you messages of the new, more private kind (NIP-17), and people cannot answer yours. '}
          Choose up to {MAX_OWN_RELAYS} relays. The list is public, your messages are not. Nostru first asks each one with an empty message if it takes messages for you: many paid relays do not.
        </Row>
        <Row className="text-xs">
          {choices.map(url => (
            <label key={url} className="flex items-center gap-2 py-0.5 font-mono text-zinc-600 dark:text-zinc-300">
              <input
                type="checkbox"
                className="accent-accent"
                checked={picked.includes(url)}
                disabled={!picked.includes(url) && picked.length >= MAX_OWN_RELAYS}
                onChange={e => setPicked(p => e.target.checked ? [...p, url] : p.filter(u => u !== url))}
              />
              <span className="truncate">{shortName(url)}</span>
              {answers.has(url) && (
                <span className={`shrink-0 font-sans ${answers.get(url) === 'taken' ? 'text-zinc-400' : 'text-red-500'}`}>{SAYS[answers.get(url)!]}</span>
              )}
            </label>
          ))}
          {error && <p role="alert" className="text-red-500 mt-1">{error}</p>}
          <div className="mt-2 flex gap-2">
            <Button look="main" onClick={() => void publish()} disabled={busy || picked.length === 0}>{busy ? 'Checking and publishing...' : 'Publish the list'}</Button>
            {list !== 'none' && <Button onClick={() => { setEditing(false); setError(''); }}>Cancel</Button>}
          </div>
        </Row>
      </Box>
    </>
  );
}
