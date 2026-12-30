import { useState, useRef, useEffect, useCallback } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { IconArrowBackUp, IconSend, IconX } from '@tabler/icons-react';
import { useConversations, usePeerRelays, useSendDM } from '../messages/hooks';
import { MessageRelaysBox } from '../messages/MessageRelaysBox';
import { PhoneBox } from '../messages/PhoneBox';
import { useDmPeople } from '../messages/people';
import { WithGifs } from '../media/GifButton';
import { useNav } from '../context/NavContext';
import { addBlock } from '../../core/store/blocks';
import { MessageBubble } from '../messages/MessageBubble';
import { QuotedPost } from '../components/QuotedPost';
import { previewOf } from '../../core/dm/shared';
import { quoteOf, withQuote } from '../../core/events/quote';
import { choosePath } from '../../core/dm/relays';
import { useAccount, useRemoteSession } from '../context/AccountContext';
import { useProfile } from '../feed/hooks';
import { encodePubkey, truncateNpub } from '../../core/keys';
import type { Outgoing } from '../../core/dm/nip17';
import type { DmProtocol, TalkMessage } from '../../core/dm/types';

export function ConversationView({ peerPubkey, post }: { peerPubkey: string; post?: NDKEvent }) {
  const { session } = useAccount();
  const remote = useRemoteSession();
  const conversations = useConversations();
  const sendDM = useSendDM();
  const profile = useProfile(peerPubkey);
  const [text, setText] = useState('');
  const [attached, setAttached] = useState(post ?? null);
  const [answerTo, setAnswerTo] = useState<TalkMessage | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const textRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const insideRef = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);

  const myPubkey = session.status === 'unlocked' ? session.account.pubkey : '';
  const conversation = conversations.find(c => c.peerPubkey === peerPubkey);
  const messages = conversation?.messages ?? [];
  const { isStranger, isTrusted, accept } = useDmPeople(conversations);
  const stranger = messages.length > 0 && isStranger(peerPubkey);
  const { pop } = useNav();
  const { peer, retry } = usePeerRelays(peerPubkey);
  const [chosen, setChosen] = useState<DmProtocol | null>(null);
  const [blocked, setBlocked] = useState<'kind' | 'group' | null>(null); // why one cannot react to a message or answer it
  const [notice, setNotice] = useState('');
  const path = peer && (chosen ?? choosePath(messages, peerPubkey, peer.list)); // null while Nostru looks
  const display = profile?.displayName ?? profile?.name ?? truncateNpub(encodePubkey(peerPubkey));

  const toEnd = useCallback(() => {
    if (atEnd.current && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, []);
  useEffect(() => {
    atEnd.current = true;
    toEnd();
  }, [messages.length, toEnd]);
  // A post in a message loads late and makes the list longer
  useEffect(() => {
    const watch = new ResizeObserver(toEnd);
    watch.observe(listRef.current!);
    watch.observe(insideRef.current!);
    return () => watch.disconnect();
  }, [toEnd]);

  const send = useCallback(async (out: Outgoing): Promise<boolean> => {
    if (sending || !peer || !path || path === 'ask') return false;
    setSending(true);
    setError('');
    setNotice('');
    try {
      const copySaved = await sendDM(peerPubkey, out, path, peer);
      if (!copySaved) setNotice('Sent. None of your relays kept your own copy, so it disappears here when you close Nostru.');
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Send failed');
      return false;
    } finally {
      setSending(false);
    }
  }, [sending, sendDM, peerPubkey, path, peer]);

  const handleSend = useCallback(async () => {
    const content = attached ? withQuote(text, quoteOf(attached)) : text.trim();
    if (!content) return;
    if (await send({ content, answerTo: path === 'nip17' ? answerTo?.id : undefined })) {
      setText('');
      setAttached(null);
      setAnswerTo(null);
    }
  }, [text, attached, answerTo, path, send]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void handleSend(); }
  }, [handleSend]);

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-2 border-b border-zinc-100 dark:border-zinc-800 shrink-0">
        <p className="text-sm font-medium truncate">{display}</p>
        <p className="text-xs text-zinc-400 font-mono truncate">{encodePubkey(peerPubkey).slice(0, 20)}...</p>
        <p className="text-xs text-zinc-400 mt-0.5">
          {!path && 'Looking for the relays where they receive messages...'}
          {path === 'nip17' && 'New private messages (NIP-17): relays do not see who wrote them.'}
          {path === 'nip04' && 'Old messages (NIP-04): the text is encrypted, but relays see who writes to whom, and when.'}
          {path === 'nip04' && Array.isArray(peer?.list) && (
            <>{' '}<button type="button" onClick={() => setChosen('nip17')} className="text-accent hover:underline">Switch to NIP-17</button></>
          )}
        </p>
      </div>

      {path === 'nip17' && <MessageRelaysBox onlyWhenMissing />}
      <PhoneBox />

      <div ref={listRef} onScroll={e => { const { scrollHeight, scrollTop, clientHeight } = e.currentTarget; atEnd.current = scrollHeight - scrollTop - clientHeight < 40; }}
        className="flex-1 overflow-y-auto">
        <div ref={insideRef} className="px-3 py-3 space-y-2">
        {messages.length === 0 ? (
          <p className="text-center text-xs text-zinc-400 mt-8">No messages yet. Say hello!</p>
        ) : (
          messages.map(msg => (
            <MessageBubble key={msg.id} msg={msg} me={myPubkey} theirName={display} trusted={isTrusted(peerPubkey)}
              answered={msg.about && (messages.find(m => m.id === msg.about?.[0]) ?? null)}
              onAnswer={() => { setAnswerTo(msg); textRef.current?.focus(); }}
              onReact={emoji => { void send({ reaction: emoji, to: msg }); }}
              onTakeBack={ids => { void send({ takeBack: ids }); }}
              onBlocked={msg.toGroup ? () => setBlocked('group') : path !== 'nip17' ? () => setBlocked('kind') : undefined} />
          ))
        )}
        </div>
      </div>

      <div className="shrink-0 px-3 pb-3 pt-2 border-t border-zinc-100 dark:border-zinc-800">
        {error && <p role="alert" className="text-xs text-red-500 mb-1">{error}</p>}
        {sending && remote && <p className="text-xs text-zinc-400 mb-1">Your phone encrypts and signs the message. Look there if it asks you.</p>}
        {notice && <p className="text-xs text-amber-600 dark:text-amber-400 mb-1">{notice}</p>}
        {path === 'ask' && peer && (
          <div className="mb-2 p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 text-xs text-zinc-600 dark:text-zinc-300">
            <p className="leading-relaxed">
              {peer.list === 'uncertain'
                ? 'Too few relays answered, so Nostru does not know whether this person can get the new private messages (NIP-17).'
                : 'The app of this person does not take the new private messages (NIP-17) yet.'}{' '}
              You can send the old kind (NIP-04): the text stays encrypted, but relays see that you write to each other, and when.
            </p>
            <div className="flex gap-3 mt-1.5">
              <button type="button" onClick={retry} className="text-accent hover:underline">Look again</button>
              <button type="button" onClick={() => setChosen('nip04')} className="text-accent hover:underline">Use the old kind</button>
            </div>
          </div>
        )}
        {(blocked === 'group' || (blocked === 'kind' && path !== 'nip17')) && (
          <div role="status" className="mb-2 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-500">
            <p className="leading-relaxed">
              {blocked === 'group' && 'This message went to several people. Nostru cannot react to it or answer it yet.'}
              {blocked === 'kind' && !path && 'Nostru is still looking for the relays where this person receives messages. Try again in a moment.'}
              {blocked === 'kind' && path && (Array.isArray(peer?.list)
                ? 'This conversation uses the old kind of messages (NIP-04), without reactions and answers to one message. This person can get the new kind too.'
                : 'Reactions and answers to one message work only in the new kind of messages (NIP-17), and Nostru found no relays where this person gets those.')}
            </p>
            <div className="flex gap-3 mt-1.5">
              {blocked === 'kind' && path && (Array.isArray(peer?.list)
                ? <button type="button" onClick={() => { setChosen('nip17'); setBlocked(null); }} className="text-accent hover:underline">Switch to NIP-17</button>
                : <button type="button" onClick={retry} className="text-accent hover:underline">Look again</button>)}
              <button type="button" onClick={() => setBlocked(null)} className="text-zinc-400 hover:underline">Close</button>
            </div>
          </div>
        )}
        {attached && <div className="mb-2"><QuotedPost event={attached} onRemove={() => setAttached(null)} removeLabel="Do not send it" /></div>}
        {answerTo && path === 'nip17' && (
          <div className="flex items-center gap-2 mb-2 pl-2 border-l-2 border-accent text-xs text-zinc-500">
            <IconArrowBackUp size={13} className="shrink-0" />
            <span className="private flex-1 min-w-0 truncate">{answerTo.from === myPubkey ? 'You' : display}: {previewOf(answerTo.content)}</span>
            <button type="button" onClick={() => setAnswerTo(null)} aria-label="Do not answer it" title="Do not answer it" className="shrink-0 text-zinc-400 hover:text-red-500"><IconX size={13} /></button>
          </div>
        )}
        {stranger && (
          <div className="mb-2 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-500">
            <p className="leading-relaxed">You do not follow this person and never wrote to them. If you answer, they know that you read this.</p>
            <div className="flex gap-3 mt-1.5">
              <button type="button" onClick={() => void accept(peerPubkey)} className="text-accent hover:underline">Accept</button>
              <button type="button" onClick={() => { void addBlock(myPubkey, peerPubkey).then(pop); }} className="text-red-500 hover:underline">Block</button>
            </div>
          </div>
        )}
        <WithGifs above onPick={gif => { setText(t => `${t.trimEnd()} ${gif}`.trim()); textRef.current?.focus(); }} disabled={sending}>
          {gifButton => (
            <div className="flex items-end gap-2">
              <div className="flex pb-2">{gifButton}</div>
              <textarea
                ref={textRef}
                autoFocus={!!post}
                value={text}
                onChange={e => setText(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                placeholder={attached ? 'Add a few words, if you like...' : 'Message...'}
                className="flex-1 px-3 py-2 text-sm rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent resize-none max-h-28 overflow-y-auto"
              />
              <button
                onClick={() => void handleSend()}
                disabled={(!text.trim() && !attached) || sending || !path || path === 'ask'}
                aria-label="Send"
                className="w-9 h-9 rounded-full bg-accent text-white flex items-center justify-center shrink-0 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-accent/90 transition-colors"
              >
                {sending
                  ? <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  : <IconSend size={15} />
                }
              </button>
            </div>
          )}
        </WithGifs>
      </div>
    </div>
  );
}
