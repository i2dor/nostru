import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { IconBolt, IconCurrencyBitcoin, IconPencilPlus, IconQrcode } from '@tabler/icons-react';
import QRCode from 'qrcode';
import { badgeRelays } from '../../core/badges/store';
import { fetchNip352Address } from '../../core/events/nip352';
import { POLL_KIND } from '../../core/events/poll';
import { isOfficial, OFFICIAL } from '../../core/feed/maker';
import { useNDK } from '../../core/ndk';
import { isSpAddress } from '../../core/nsp';
import { getFeedback, saveFeedback } from '../../core/store/feedback';
import { FEEDBACK, FEEDBACK_KINDS, feedbackText, GET_IT, MAX_ANSWER, pollToShow, SHARE_TEXT, versionsIn, type FeedbackKind } from '../../core/support';
import { CopyButton } from '../components/CopyButton';
import { Box, Button, Row, Segmented } from '../components/parts';
import { ScreenHead } from '../components/ScreenHead';
import { ZapModal } from '../components/ZapModal';
import { useAccount, useRemoteSession } from '../context/AccountContext';
import { useGo } from '../context/GoContext';
import { useNav } from '../context/NavContext';
import { useWrite } from '../context/QuoteContext';
import { useCollect, useConfiguredRelays } from '../feed/hooks';
import { useFindRelays } from '../messages/groups';
import { useSendDM } from '../messages/hooks';
import { MessageRelaysBox } from '../messages/MessageRelaysBox';
import { PollBox } from '../polls/PollBox';

const AMOUNTS = [21, 100, 1000, 5000];
const ISSUES = 'https://github.com/i2dor/nostru/issues';
const link = 'text-accent hover:underline';
const quiet = 'text-xs leading-relaxed text-zinc-500 dark:text-zinc-400';

// For whoever likes Nostru and wants to help. Only who opens this page sees it: nothing else in Nostru asks for it.
export function SupportScreen({ pubkey }: { pubkey: string }) {
  const { push } = useNav();
  const go = useGo();
  const [zap, setZap] = useState<number | null>(null);
  const own = isOfficial(pubkey);
  return (
    <div className="flex h-full flex-col">
      <ScreenHead title="Help Nostru grow">Nostru is free and has no ads. If you find it useful, here is how you can help. Nothing is expected.</ScreenHead>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        <Spread />
        {own ? (
          <Box title="You are in the account of Nostru">
            <Row className={quiet}>Others see here how to zap this account and how to write to it. What they write comes to <button type="button" onClick={() => go({ to: 'place', place: 'messages' })} className={link}>Messages</button>, under Message requests.</Row>
            <Row className="space-y-2"><p className={quiet}>A poll that you make with this account stands here until it ends, and two weeks more.</p><Button onClick={() => go({ to: 'write', wish: 'poll' })}>Make a poll</Button></Row>
          </Box>
        ) : <>
          <Box title="Send sats">
            <Row className="space-y-2.5">
              <p className={quiet}><strong className="font-semibold text-zinc-700 dark:text-zinc-200">By Lightning.</strong> They go to <button type="button" onClick={() => push({ view: 'profile', pubkey: OFFICIAL })} className={link}>the account of Nostru</button> as a zap, which is public, with what you write in it. Without a connected wallet you get a QR code for any Lightning app.</p>
              <div className="flex flex-wrap gap-2">
                {AMOUNTS.map(sats => <Button key={sats} onClick={() => setZap(sats)} aria-label={`Zap ${sats} sats`}><IconBolt size={13} className="text-zap" /> {sats.toLocaleString()}</Button>)}
                <Button onClick={() => setZap(21)}>Another amount</Button>
              </div>
            </Row>
            <Silent />
          </Box>
          <Feedback key={pubkey} pubkey={pubkey} />
        </>}
        <Question />
      </div>
      {zap !== null && <ZapModal amount={zap} event={{ pubkey: OFFICIAL, id: '', content: '', tags: [] } as unknown as NDKEvent} onClose={() => setZap(null)} />}
    </div>
  );
}

// The QR code of a link or an address, behind a button
function useCode(text: string) {
  const [picture, setPicture] = useState('');
  const show = () => {
    if (picture) setPicture('');
    else void QRCode.toDataURL(text, { width: 560, margin: 2 }).then(setPicture).catch(() => { /* the text is there too */ });
  };
  return { picture, button: <Button onClick={show} aria-expanded={!!picture}><IconQrcode size={13} /> {picture ? 'Hide the QR code' : 'QR code'}</Button> };
}

function Spread() {
  const write = useWrite();
  return (
    <Box title="Spread the word">
      <Row className="space-y-2.5">
        <p className={quiet}>Tell a friend, or your followers. You see the post and can change it before it goes out.</p>
        {write && <Button onClick={() => write(SHARE_TEXT)}><IconPencilPlus size={13} /> Write a post</Button>}
      </Row>
      {GET_IT.map(place => <Link key={place.url} {...place} />)}
    </Box>
  );
}

function Link({ name, url }: { name: string; url: string }) {
  const { picture, button } = useCode(url);
  return (
    <Row className="space-y-2.5">
      <p className={quiet}><strong className="font-semibold text-zinc-700 dark:text-zinc-200">{name}.</strong> <a href={url} target="_blank" rel="noopener noreferrer" className={`break-all ${link}`}>{url.replace('https://', '')}</a></p>
      <div className="flex flex-wrap gap-2"><CopyButton text={url} label="Copy link" />{button}</div>
      {picture && <img src={picture} alt={`QR code of the link to ${name}`} className="w-52 max-w-full rounded-lg" />}
    </Row>
  );
}

// Only an address that the account of Nostru has on its profile, so that no other copy of Nostru has to be trusted for it
function Silent() {
  const { ndk } = useNDK();
  const [address, setAddress] = useState<string | null>(null);
  const { picture, button } = useCode(address ?? '');
  useEffect(() => {
    if (!ndk) return;
    let gone = false;
    fetchNip352Address(ndk, OFFICIAL).then(found => { if (!gone) setAddress(found && isSpAddress(found) ? found : null); }).catch(() => { /* then only Lightning is offered */ });
    return () => { gone = true; };
  }, [ndk]);
  if (!address) return null;
  return (
    <Row className="space-y-2.5">
      <p className={quiet}><strong className="font-semibold text-zinc-700 dark:text-zinc-200">By Silent Payments.</strong> On the blockchain, for a larger amount, from a Bitcoin wallet that can send to such an address. It is always the same one, but nobody else can tell which payments went to it.</p>
      <div className="flex flex-wrap items-center gap-2">
        <span title={address} className="flex min-w-0 items-center gap-1 font-mono text-xs text-zinc-500"><IconCurrencyBitcoin size={13} className="shrink-0 text-amber-500" />{address.slice(0, 14)}...{address.slice(-8)}</span>
        <CopyButton text={address} address />
        {button}
      </div>
      {picture && <img src={picture} alt="QR code of the Silent Payments address" className="w-52 max-w-full rounded-lg" />}
    </Row>
  );
}

interface Begun { kind: FeedbackKind; answers: Record<string, string> }

const NOTHING: Begun = { kind: 'idea', answers: {} };
const KEEP_MS = 400;

// What was begun here and not sent, also after Nostru was closed
function useBegun(pubkey: string): [Begun, (change: (before: Begun) => Begun) => void] {
  const [begun, setBegun] = useState<Begun | null>(null); // null until it is read
  useEffect(() => {
    let gone = false;
    void getFeedback(pubkey).then(text => JSON.parse(text) as Begun).catch(() => NOTHING).then(saved => { if (!gone) setBegun(now => now ?? { kind: saved.kind in FEEDBACK ? saved.kind : 'idea', answers: saved.answers ?? {} }); });
    return () => { gone = true; };
  }, [pubkey]);
  const last = useRef<string | null>(null);
  const keep = useCallback(() => {
    if (last.current === null) return;
    void saveFeedback(pubkey, last.current).catch(() => { /* it stays on the screen */ });
    last.current = null;
  }, [pubkey]);
  const change = useCallback((how: (before: Begun) => Begun) => setBegun(before => {
    const now = how(before ?? NOTHING);
    last.current = Object.values(now.answers).some(a => a.trim()) ? JSON.stringify(now) : '';
    return now;
  }), []);
  useEffect(() => {
    const timer = setTimeout(keep, KEEP_MS);
    return () => clearTimeout(timer);
  }, [begun, keep]);
  useEffect(() => keep, [keep]); // when the page closes at once
  return [begun ?? NOTHING, change];
}

function Feedback({ pubkey }: { pubkey: string }) {
  const { push } = useNav();
  const { session } = useAccount();
  const remote = useRemoteSession();
  const sendDM = useSendDM();
  const findRelays = useFindRelays();
  const [{ kind, answers }, setBegun] = useBegun(pubkey);
  const [withVersions, setWithVersions] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<'' | 'sent' | 'no-answer'>('');

  const versions = versionsIn(chrome.runtime.getManifest().version, navigator.userAgent);
  const text = feedbackText(kind, answers, kind === 'problem' && withVersions ? versions : '');

  const send = async () => {
    if (busy || !text || session.status !== 'unlocked') return;
    setBusy(true);
    setError('');
    try {
      const relays = await findRelays([OFFICIAL]);
      if (!Array.isArray(relays.get(OFFICIAL)?.list)) throw new Error('Nostru did not find where its account gets private messages. Try again in a moment.');
      const { copy } = await sendDM([OFFICIAL], { content: text }, 'nip17', relays);
      setBegun(() => ({ kind, answers: {} }));
      setSent(copy === 'kept' ? 'sent' : 'no-answer');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'It could not be sent. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
    <Box title="Tell us what you think">
      {sent ? (
        <Row className="space-y-2">
          <p role="status" className="text-sm">Thank you! Your message is on its way.</p>
          <p className={quiet}>{sent === 'sent' ? 'An answer comes to your Messages, in this conversation.' : 'But the relays where you receive messages did not take your own copy, so an answer may not reach you. In Messages, press Check them.'}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => push({ view: 'conversation', people: [OFFICIAL] })}>Open the conversation</Button>
            <Button onClick={() => setSent('')}>Write something else</Button>
          </div>
        </Row>
      ) : (
        <Row className="space-y-3">
          <Segmented wide label="What it is about" options={FEEDBACK_KINDS.map(k => [k, FEEDBACK[k].name] as const)} value={kind} onChange={k => { setError(''); setBegun(b => ({ ...b, kind: k })); }} />
          {FEEDBACK[kind].questions.map(question => (
            <label key={question} className="block space-y-1">
              <span className="text-xs text-zinc-600 dark:text-zinc-300">{question}</span>
              <textarea value={answers[question] ?? ''} onChange={e => { const said = e.target.value; setBegun(b => ({ ...b, answers: { ...b.answers, [question]: said } })); }}
                rows={2} maxLength={MAX_ANSWER} disabled={busy}
                className="block w-full resize-y rounded-md border border-zinc-300 bg-transparent px-2 py-1.5 text-sm focus:border-accent focus:outline-none dark:border-zinc-700" />
            </label>
          ))}
          {kind === 'problem' && (
            <label className={`flex items-center gap-2 ${quiet}`}>
              <input type="checkbox" className="accent-accent" checked={withVersions} onChange={e => setWithVersions(e.target.checked)} />
              Add: {versions}
            </label>
          )}
          <p className={quiet}>{FEEDBACK[kind].questions.length > 1 && 'Answer what you like, the rest can stay empty. '}It goes as an encrypted private message from your account to the account of Nostru, so nobody else can read it. Leave out keys and passwords.</p>
          {error && <p role="alert" className="text-xs text-red-500">{error} You can also write <a href={ISSUES} target="_blank" rel="noopener noreferrer" className="underline">on GitHub</a>, where everyone can read it.</p>}
          {busy && remote && <p className={quiet}>Your phone encrypts and signs the message. Look there if it asks you.</p>}
          <Button look="main" onClick={() => void send()} disabled={busy || !text}>{busy ? 'Sending...' : 'Send'}</Button>
        </Row>
      )}
    </Box>
    {/* Without a list of message relays no answer can come. Most people have one, and then nothing stands here. */}
    <div className="empty:hidden [&>section]:!m-0"><MessageRelaysBox onlyWhenMissing /></div>
    </>
  );
}

// The poll of the account of Nostru, when there is one
function Question() {
  const configured = useConfiguredRelays();
  const relays = useMemo(() => configured && badgeRelays(configured), [configured]);
  const found = useCollect([{ kinds: [POLL_KIND as number], authors: [OFFICIAL], limit: 10 }], relays, 5000);
  const poll = useMemo(() => pollToShow(found?.events ?? []), [found]);
  if (!poll) return null;
  return (
    <Box title="A question for you">
      <Row className="space-y-1.5">
        <p className="whitespace-pre-wrap break-words text-sm">{poll.content}</p>
        <PollBox key={poll.id} event={poll} />
      </Row>
    </Box>
  );
}
