import { useEffect, useRef, useState } from 'react';
import { IconArrowBackUp, IconCheck, IconCopy, IconDots, IconMoodSmile, IconNotes, IconPencil, IconTrash } from '@tabler/icons-react';
import { previewOf, readShared } from '../../core/dm/shared';
import { groupReactions } from '../../core/dm/talk';
import type { TalkMessage } from '../../core/dm/types';
import { exactTime } from '../../core/time';
import { Button } from '../components/parts';
import { EmojiBox } from '../media/EmojiBox';
import { useNear } from '../feed/near';
import { useTranslated } from '../translate/useTranslated';
import type { Colour } from './colours';
import { GroupFace } from './GroupFace';
import { SentFileView } from './SentFileView';
import { SharedItems } from './SharedItems';

const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const itemClass = 'flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800';
const toolClass = 'p-1 rounded text-zinc-400 hover:text-accent hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors';

// The hour is enough for today
function formatTime(ts: number): string {
  const date = new Date(ts * 1000);
  const hour = { hour: '2-digit', minute: '2-digit' } as const;
  if (date.toDateString() === new Date().toDateString()) return date.toLocaleTimeString(undefined, hour);
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', ...hour });
}

export function MessageBubble({ msg, me, nameOf, colourOf, first = true, onPerson, trusted, answered, onAnswer, onReact, onTakeBack, onKeep, onEdit, onDelete, forAll = false, onBlocked }: {
  msg: TalkMessage;
  me: string;
  nameOf: (pubkey: string) => string;
  colourOf?: (pubkey: string) => Colour; // in a group: then the writer's face and name stand above, in their colour
  first?: boolean;                   // the one before is by someone else
  onPerson?: (pubkey: string) => void;
  trusted: boolean;
  answered?: TalkMessage | null;     // the message that this one answers; null: it is not here
  onAnswer: () => void;
  onReact: (emoji: string) => void;
  onTakeBack: (ids: string[]) => void;
  onKeep: () => void;                // saves it to the notes to oneself
  onEdit?: () => void;               // only one's own words, in the new kind of messages
  onDelete: (everyone: boolean) => void;
  forAll?: boolean;                  // the others can be asked to delete it too
  onBlocked?: () => void;            // the other person cannot get these three: says why
}) {
  const [picking, setPicking] = useState<'few' | 'all' | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (picking) boxRef.current?.scrollIntoView({ block: 'nearest' }); }, [picking]);
  const [more, setMore] = useState(false);
  const [asking, setAsking] = useState(false); // whether to delete it
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (more || asking) moreRef.current?.scrollIntoView({ block: 'nearest' }); }, [more, asking]);
  const [copied, setCopied] = useState(false);
  const isMine = msg.from === me;
  const colour = isMine ? undefined : colourOf?.(msg.from);
  const { words: said, items } = readShared(msg.content);
  const words = said.trim();
  const placeRef = useRef<HTMLDivElement>(null);
  const near = useNear(placeRef);
  const { text, language, line } = useTranslated(isMine ? '' : words, msg.from, { near: near && !isMine, short: true });
  const bubble = words !== '' || (items.length === 0 && !msg.file) || answered !== undefined;
  const reactions = groupReactions(msg.reactions, me);

  const copy = () => {
    void navigator.clipboard.writeText(msg.content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };
  const toggle = (emoji: string) => {
    setPicking(null);
    const mine = reactions.find(r => r.emoji === emoji)?.mine ?? [];
    if (mine.length > 0) onTakeBack(mine);
    else onReact(emoji);
  };

  const time = (
    <p title={exactTime(msg.timestamp)} className={`text-[10px] mt-1 ${isMine && bubble ? 'text-white/60' : colour ? 'text-zinc-500 dark:text-zinc-400' : 'text-zinc-400'}`}>
      {formatTime(msg.timestamp)}{msg.edited && ' · edited'}{msg.expires && ` · disappears ${formatTime(msg.expires)}`}{msg.protocol === 'nip04' && ' · NIP-04'}{line && <> · {line}</>}
    </p>
  );

  return (
    <div ref={placeRef} id={`message-${msg.id}`} className={`group flex flex-col gap-1 rounded-xl ${isMine ? 'items-end' : 'items-start'} ${colour ? 'pl-8' : ''} ${colour && first ? 'pt-1.5' : ''}`}>
      {colour && first && (
        <div className="-ml-8 flex items-center gap-2 pl-0.5">
          <GroupFace pubkey={msg.from} name={nameOf(msg.from)} colour={colour} trusted={trusted} onOpen={() => onPerson?.(msg.from)} />
          <p className={`text-xs font-semibold ${colour.name}`}>{nameOf(msg.from)}</p>
        </div>
      )}
      <div className={`relative flex w-full items-center gap-1 ${isMine ? 'flex-row-reverse' : ''}`}>
        <div className={`private flex flex-col gap-1 min-w-0 max-w-[75%] ${isMine ? 'items-end' : 'items-start'}`}>
          {bubble && (
            <div className={`max-w-full px-3 py-2 rounded-2xl text-sm leading-relaxed ${
              isMine ? 'bg-accent text-white rounded-br-sm' : `${colour?.bubble ?? 'bg-zinc-100 dark:bg-zinc-800'} text-zinc-900 dark:text-zinc-100 rounded-bl-sm`}`}>
              {answered !== undefined && (
                <button type="button" disabled={!answered}
                  onClick={() => document.getElementById(`message-${answered?.id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })}
                  className={`block w-full mb-1 pl-2 border-l-2 text-left text-xs ${isMine ? 'border-white/60 text-white/80' : 'border-accent text-zinc-500 dark:text-zinc-400'}`}>
                  {answered && <span className={`block font-medium ${!isMine && answered.from !== me ? colourOf?.(answered.from).name ?? '' : ''}`}>{answered.from === me ? 'You' : nameOf(answered.from)}</span>}
                  <span className="block line-clamp-2 break-words">{answered ? previewOf(answered) : 'A message that is not here any more'}</span>
                </button>
              )}
              {words && <p lang={text === null ? undefined : language} className="whitespace-pre-wrap break-words">{text ?? words}</p>}
              {time}
            </div>
          )}
          {msg.file && <SentFileView file={msg.file} trusted={isMine || trusted} />}
          {items.length > 0 && <div className="w-full"><SharedItems items={items} trusted={isMine || trusted} /></div>}
          {!bubble && time}
        </div>
        <div className={`flex shrink-0 transition-opacity ${picking || copied || more ? '' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'}`}>
          <button type="button" onClick={onBlocked ?? (() => setPicking(p => (p ? null : 'few')))} aria-label="React" title="React" aria-expanded={!!picking} className={toolClass}>
            <IconMoodSmile size={15} />
          </button>
          <button type="button" onClick={onBlocked ?? onAnswer} aria-label="Answer this message" title="Answer this message" className={toolClass}>
            <IconArrowBackUp size={15} />
          </button>
          {msg.content && (
            <button type="button" onClick={copy} aria-label="Copy" title="Copy" className={toolClass}>
              {copied ? <IconCheck size={15} className="text-green-500" /> : <IconCopy size={15} />}
            </button>
          )}
          <button type="button" onClick={() => setMore(m => !m)} aria-label="More" title="More" aria-expanded={more} className={toolClass}>
            <IconDots size={15} />
          </button>
          {more && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMore(false)} />
              <div ref={moreRef} className={`absolute top-full z-50 mt-1 min-w-40 rounded-md border border-zinc-200 bg-white py-1 text-xs shadow-lg dark:border-zinc-700 dark:bg-zinc-900 ${isMine ? 'right-0' : 'left-0'}`}>
                {onEdit && <button type="button" onClick={() => { setMore(false); onEdit(); }} className={itemClass}><IconPencil size={14} /> Edit</button>}
                <button type="button" onClick={() => { setMore(false); onKeep(); }} className={itemClass}><IconNotes size={14} /> Save to your notes</button>
                <button type="button" onClick={() => { setMore(false); setAsking(true); }} className={`${itemClass} text-red-500 dark:text-red-400`}><IconTrash size={14} /> Delete</button>
              </div>
            </>
          )}
          {picking && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setPicking(null)} />
              <div ref={boxRef} className={`absolute top-full mt-1 z-50 border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-lg ${isMine ? 'right-0' : 'left-0'} ${picking === 'all' ? 'w-60 p-2 rounded-xl' : 'flex gap-0.5 p-1 rounded-full'}`}>
                {picking === 'all' ? <EmojiBox onPick={toggle} /> : <>
                {EMOJIS.map(emoji => (
                  <button key={emoji} type="button" onClick={() => toggle(emoji)} className="w-7 h-7 rounded-full text-base leading-none hover:bg-zinc-100 dark:hover:bg-zinc-800">{emoji}</button>
                ))}
                <button type="button" onClick={() => setPicking('all')} aria-label="More emojis" title="More emojis" className="w-7 h-7 rounded-full flex items-center justify-center text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"><IconDots size={15} /></button>
                </>}
              </div>
            </>
          )}
        </div>
      </div>
      {asking && (
        <div ref={moreRef} role="alertdialog" aria-label="Delete this message?" className="max-w-[85%] space-y-2 rounded-md border border-zinc-200 px-3 py-2.5 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          <p className="leading-relaxed">
            <strong className="font-semibold text-zinc-800 dark:text-zinc-100">Delete this message?</strong>{' '}
            {forAll ? 'For everyone: the others are asked to delete it too. Their app may not do it, and they may have read it already.'
              : isMine ? 'Nostru asks the relays to delete it too. The other person may have it already.' : `It goes away for you only. ${nameOf(msg.from)} keeps it.`}
          </p>
          <div className="flex flex-wrap gap-2">
            {forAll && <Button onClick={() => { setAsking(false); onDelete(true); }} className="!text-red-500 dark:!text-red-400">For everyone</Button>}
            <Button onClick={() => { setAsking(false); onDelete(false); }} className="!text-red-500 dark:!text-red-400">{forAll ? 'Only for me' : 'Delete'}</Button>
            <Button onClick={() => setAsking(false)}>Cancel</Button>
          </div>
        </div>
      )}
      {reactions.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {reactions.map(({ emoji, people, mine }) => {
            const who = people.map(p => (p === me ? 'You' : nameOf(p))).join(', ');
            return (
              <button key={emoji} type="button" disabled={!!onBlocked} onClick={() => toggle(emoji)} title={mine.length > 0 ? `${who}. Press to take it back.` : who}
                className={`px-1.5 py-0.5 rounded-full border text-xs leading-none ${mine.length > 0 ? 'border-accent bg-accent/10' : 'border-zinc-200 dark:border-zinc-700'}`}>
                {emoji}{people.length > 1 && ` ${people.length}`}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
