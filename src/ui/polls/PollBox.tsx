import { useContext, useEffect, useMemo, useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { IconCheck } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { chosenIn, hasEnded, lastVotes, readPoll, tally, VOTE_KIND, voteOf } from '../../core/events/poll';
import { sendTo, signPost } from '../../core/events/publish';
import { plain } from '../../core/relays/others';
import { getWotCache } from '../../core/store/wot';
import { exactTime } from '../../core/time';
import { useAccount } from '../context/AccountContext';
import { useCollect, useConfiguredRelays } from '../feed/hooks';
import { NearContext } from '../feed/near';
import { useVotes } from './useVotes';

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function left(seconds: number): string {
  if (seconds < 3600) return count(Math.max(1, Math.round(seconds / 60)), 'minute');
  if (seconds < 48 * 3600) return count(Math.round(seconds / 3600), 'hour');
  return count(Math.round(seconds / 86400), 'day');
}

// The answers of a poll. Relays that the poll names are asked only when the reader votes or wants the results: whoever
// made it picked them, and could otherwise see who scrolled past.
export function PollBox({ event }: { event: NDKEvent }) {
  const { ndk } = useNDK();
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const configured = useConfiguredRelays();
  const near = useContext(NearContext);
  const poll = useMemo(() => readPoll(event), [event]);
  const [picked, setPicked] = useState<string[]>([]);
  const [sent, setSent] = useState<NDKEvent | null>(null);
  const [asked, setAsked] = useState(false);
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [round, setRound] = useState(0);
  const [network, setNetwork] = useState<ReadonlySet<string> | null>(null);
  const [onlyNetwork, setOnlyNetwork] = useState(false);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));

  const endsAt = poll?.endsAt;
  useEffect(() => {
    if (endsAt !== undefined && endsAt <= Math.floor(Date.now() / 1000)) return;
    const tick = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 30_000);
    return () => clearInterval(tick);
  }, [endsAt]);

  // Whether this account voted already, asked only on its own relays
  const own = useCollect(me && poll && near ? [{ kinds: [VOTE_KIND as number], authors: [me], '#e': [event.id] }] : null, configured, 5000);
  const relays = useMemo(() => {
    if (!poll || !configured) return null;
    return Array.from(new Map([...poll.relays, ...configured].map(url => [plain(url), url])).values());
  }, [poll, configured]);

  const mineIs = (events: NDKEvent[]) => poll && lastVotes(event.id, poll, events, now).get(me);
  const voted = mineIs([...(own?.events ?? []), ...(sent ? [sent] : [])]);
  const open = asked || !!voted || (!!me && event.pubkey === me);
  const votes = useVotes(event.id, poll, open ? relays : null, round);

  useEffect(() => {
    if (!open || !me) return;
    void getWotCache(me).then(wot => { if (wot?.entries.length) setNetwork(new Set([...wot.entries, me])); });
  }, [open, me]);

  if (!poll) return <p className="text-xs italic text-zinc-400">This poll has no answers that Nostru can read.</p>;

  const all = [...votes.events, ...(own?.events ?? []), ...(sent ? [sent] : [])];
  const last = lastVotes(event.id, poll, all, now);
  const mine = last.get(me);
  const mineChosen = mine ? chosenIn(mine, poll) : [];
  const ended = hasEnded(poll, now);
  const everyone = tally(last, poll);
  const close = network && tally(last, poll, network);
  const shown = onlyNetwork && close ? close : everyone;
  const choosing = !ended && !!me && (!open || changing);

  const toggle = (id: string) => {
    setError('');
    setPicked(before => (!poll.multiple ? [id] : before.includes(id) ? before.filter(p => p !== id) : [...before, id]));
  };

  const vote = async () => {
    if (!ndk || !relays || busy || picked.length === 0) return;
    setBusy(true);
    setError('');
    try {
      const at = Math.max(Math.floor(Date.now() / 1000), (mine?.created_at ?? 0) + 1);
      if (poll.endsAt !== undefined && at > poll.endsAt) throw new Error('This poll has ended meanwhile.');
      const signed = await signPost(ndk, voteOf(event.id, picked), at);
      await sendTo(ndk, signed, relays);
      setSent(signed);
      setNow(Math.floor(Date.now() / 1000));
      setChanging(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No relay took your vote.');
    } finally {
      setBusy(false);
    }
  };

  const when = poll.endsAt === undefined ? '' : ended ? `ended ${exactTime(poll.endsAt)}` : `${left(poll.endsAt - now)} left`;
  const link = 'text-accent hover:underline disabled:opacity-40';

  return (
    <div className="space-y-2 pt-1 cursor-default" onClick={e => e.stopPropagation()}>
      {choosing ? (
        <div role={poll.multiple ? 'group' : 'radiogroup'} className="space-y-1.5">
          {poll.answers.map(({ id, label }) => {
            const on = picked.includes(id);
            return (
              <button
                key={id}
                type="button"
                role={poll.multiple ? 'checkbox' : 'radio'}
                aria-checked={on}
                disabled={busy}
                onClick={() => toggle(id)}
                className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                  on ? 'border-accent bg-accent/10' : 'border-zinc-200 dark:border-zinc-700 hover:border-accent/60'}`}
              >
                <span className={`flex h-4 w-4 shrink-0 items-center justify-center border ${poll.multiple ? 'rounded' : 'rounded-full'} ${on ? 'border-accent bg-accent text-white' : 'border-zinc-300 dark:border-zinc-600'}`}>
                  {on && <IconCheck size={11} />}
                </span>
                <span className="min-w-0 break-words">{label}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-1.5">
          {poll.answers.map(({ id, label }) => {
            const n = shown.counts.get(id) ?? 0;
            const share = shown.people ? Math.round((n * 100) / shown.people) : 0;
            return (
              <div key={id} className="relative overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-2 text-sm">
                {open && <div className="absolute inset-y-0 left-0 bg-accent/15" style={{ width: `${share}%` }} />}
                <div className="relative flex items-center gap-2">
                  <span className="min-w-0 flex-1 break-words">{label}</span>
                  {mineChosen.includes(id) && <IconCheck size={14} className="shrink-0 text-accent" aria-label="Your vote" />}
                  {open && <span className="shrink-0 text-xs tabular-nums text-zinc-500" title={count(n, 'vote')}>{share}%</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {open && close && (
        <div className="flex gap-1.5">
          {([[false, `Everyone (${everyone.people})`], [true, `Your network (${close.people})`]] as const).map(([value, label]) => (
            <button key={label} type="button" aria-pressed={onlyNetwork === value} onClick={() => setOnlyNetwork(value)}
              className={`rounded-full px-2.5 py-0.5 text-xs transition-colors ${onlyNetwork === value ? 'bg-accent text-white' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'}`}>
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
        {choosing && (
          <button type="button" onClick={() => void vote()} disabled={busy || picked.length === 0 || !relays}
            className="rounded-lg bg-accent px-3 py-1.5 font-medium text-white hover:bg-accent/90 disabled:opacity-50">
            {busy ? 'Voting...' : 'Vote'}
          </button>
        )}
        <span>
          {[poll.multiple ? 'Several answers' : '', open ? (votes.done ? `${shown.people} ${shown.people === 1 ? 'person' : 'people'} voted` : 'Counting...') : '', when].filter(Boolean).join(' · ')}
        </span>
        {!open && <button type="button" onClick={() => setAsked(true)} className={link}>Show results</button>}
        {open && votes.done && !choosing && <button type="button" onClick={() => setRound(r => r + 1)} className={link}>Count again</button>}
        {open && !choosing && !ended && me && (
          <button type="button" onClick={() => { setPicked(mineChosen); setChanging(true); }} className={link}>{mineChosen.length ? 'Change your vote' : 'Vote'}</button>
        )}
        {changing && choosing && <button type="button" onClick={() => setChanging(false)} disabled={busy} className="hover:underline">Cancel</button>}
      </div>
      {choosing && <p className="text-xs text-zinc-400">Votes are public: everyone can see who voted for what.</p>}
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
