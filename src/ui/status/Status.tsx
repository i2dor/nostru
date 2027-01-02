import { useEffect, useState } from 'react';
import { IconExternalLink, IconMessageCircle, IconMusic, IconPencil } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { LONGEST_STATUS, publishStatus, STATUS_HOURS, type Status } from '../../core/events/status';
import { publicAddress } from '../../core/relays/safe';
import { takeStatus } from '../../core/feed/statuses';
import { exactTime } from '../../core/time';
import { ChatText } from '../components/NoteCard';
import { Box, Button, FIELD, Row, Segmented } from '../components/parts';
import { useStatuses, useStatusLine } from './hooks';

const SignOf = ({ sort, size = 13 }: { sort: Status['sort']; size?: number }) =>
  (sort === 'music' ? <IconMusic size={size} className="shrink-0" aria-label="Listening to" /> : <IconMessageCircle size={size} className="shrink-0" aria-label="Status" />);

// Under the name in a post, of the people that the user follows. Names of others in it are codes, so they stay out here.
export function StatusLine({ pubkey }: { pubkey: string }) {
  const status = useStatusLine(pubkey);
  const text = status?.text.replace(/(?:nostr:)?n(?:pub|profile|ote|event|addr)1[a-z0-9]+/gi, '').replace(/\s+/g, ' ').trim();
  if (!status || !text) return null;
  return <p title={text} className="flex items-center gap-1 text-xs text-zinc-400"><SignOf sort={status.sort} size={12} /> <span className="truncate">{text}</span></p>;
}

// On a profile, and for its owner the place to change it
export function ProfileStatus({ pubkey, isSelf }: { pubkey: string; isSelf: boolean }) {
  const shown = useStatuses(pubkey, true);
  const [open, setOpen] = useState(false);
  const own = shown.find(status => status.sort === 'general') ?? null;
  return (
    <>
      {shown.map(status => (
        <p key={status.sort} className="flex items-start gap-1.5 text-sm text-zinc-600 dark:text-zinc-300">
          <span className="mt-[3px] text-zinc-400"><SignOf sort={status.sort} size={14} /></span>
          <span className="min-w-0 break-words" title={status.until === null ? undefined : `Until ${exactTime(status.until)}`}><ChatText content={status.text} showPictures={false} /></span>
          {status.link && <a href={status.link} target="_blank" rel="noopener noreferrer" aria-label="Open the link" title={status.link} className="mt-0.5 shrink-0 text-accent"><IconExternalLink size={14} /></a>}
          {isSelf && !open && status === own && <button type="button" onClick={() => setOpen(true)} aria-label="Change your status" title="Change your status" className="mt-0.5 shrink-0 text-zinc-400 hover:text-accent"><IconPencil size={14} /></button>}
        </p>
      ))}
      {isSelf && !own && !open && <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-accent hover:underline"><IconMessageCircle size={13} /> Set a status</button>}
      {isSelf && open && <StatusBox now={own} onClose={() => setOpen(false)} />}
    </>
  );
}

function StatusBox({ now, onClose }: { now: Status | null; onClose: () => void }) {
  const { ndk } = useNDK();
  const [text, setText] = useState(now?.text ?? '');
  const [link, setLink] = useState(now?.link ?? '');
  const [hours, setHours] = useState<number>(24);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const send = async (away = false) => {
    if (!ndk || busy) return;
    if (!away && link.trim() && !publicAddress(link)) { setError('The link has to be a whole address that begins with https://'); return; }
    setBusy(true);
    setError('');
    try {
      takeStatus(await publishStatus(ndk, away ? null : { text, link, hours }, now));
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'It could not be signed.');
      setBusy(false);
    }
  };

  return (
    <Box title="Your status">
      <Row className="space-y-2">
        <form onSubmit={e => { e.preventDefault(); if (text.trim()) void send(); }} className="space-y-2">
          <p className="text-xs text-zinc-400">One line next to your name, for everyone: what you do, read or listen to, or that you are away.</p>
          <input autoFocus value={text} onChange={e => setText(e.target.value)} maxLength={LONGEST_STATUS} placeholder="Building, back on Monday" aria-label="Your status" className={FIELD} />
          <input value={link} onChange={e => setLink(e.target.value)} placeholder="https:// (a link, if you like)" aria-label="Link" className={FIELD} />
          <p className="pt-1 text-xs text-zinc-500">How long it stays</p>
          <Segmented label="How long it stays" options={STATUS_HOURS} value={hours} onChange={setHours} wide />
          {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" look="main" disabled={busy || !text.trim()}>{busy ? 'One moment...' : 'Show it'}</Button>
            {now && <Button onClick={() => void send(true)} disabled={busy}>Take it away</Button>}
            <Button onClick={onClose} disabled={busy}>Cancel</Button>
          </div>
        </form>
      </Row>
    </Box>
  );
}
