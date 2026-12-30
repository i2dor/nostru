import { useState, useRef, useEffect, useCallback } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { IconSend } from '@tabler/icons-react';
import { useConversations, usePeerRelays, useSendDM } from '../messages/hooks';
import { MessageRelaysBox } from '../messages/MessageRelaysBox';
import { PhoneBox } from '../messages/PhoneBox';
import { SharedPosts } from '../messages/SharedPosts';
import { QuotedPost } from '../components/QuotedPost';
import { readShared } from '../../core/dm/shared';
import { quoteOf, withQuote } from '../../core/events/quote';
import { choosePath } from '../../core/dm/relays';
import { useAccount, useRemoteSession } from '../context/AccountContext';
import { useProfile } from '../feed/hooks';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { exactTime } from '../../core/time';
import type { DecryptedMessage, DmProtocol } from '../../core/dm/types';

// The hour is enough for today
function formatTime(ts: number): string {
  const date = new Date(ts * 1000);
  const hour = { hour: '2-digit', minute: '2-digit' } as const;
  if (date.toDateString() === new Date().toDateString()) return date.toLocaleTimeString(undefined, hour);
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', ...hour });
}

function MessageBubble({ msg, isMine, trusted }: { msg: DecryptedMessage; isMine: boolean; trusted: boolean }) {
  const { words, posts } = readShared(msg.content);
  const bubble = words !== '' || posts.length === 0;
  const time = (
    <p title={exactTime(msg.timestamp)} className={`text-[10px] mt-1 ${isMine && bubble ? 'text-white/60' : 'text-zinc-400'}`}>
      {formatTime(msg.timestamp)}{msg.protocol === 'nip04' && ' · NIP-04'}{msg.toGroup && ' · sent to a group'}
    </p>
  );
  return (
    <div className={`flex flex-col gap-1 ${isMine ? 'items-end' : 'items-start'}`}>
      {bubble && (
        <div
          className={`max-w-[75%] px-3 py-2 rounded-2xl text-sm leading-relaxed ${
            isMine
              ? 'bg-accent text-white rounded-br-sm'
              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-bl-sm'
          }`}
        >
          <p className="break-words">{words}</p>
          {time}
        </div>
      )}
      {posts.length > 0 && <div className="w-[85%]"><SharedPosts posts={posts} trusted={isMine || trusted} /></div>}
      {!bubble && time}
    </div>
  );
}

export function ConversationView({ peerPubkey, post }: { peerPubkey: string; post?: NDKEvent }) {
  const { session } = useAccount();
  const remote = useRemoteSession();
  const conversations = useConversations();
  const sendDM = useSendDM();
  const profile = useProfile(peerPubkey);
  const [text, setText] = useState('');
  const [attached, setAttached] = useState(post ?? null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const insideRef = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);

  const myPubkey = session.status === 'unlocked' ? session.account.pubkey : '';
  const conversation = conversations.find(c => c.peerPubkey === peerPubkey);
  const messages = conversation?.messages ?? [];
  const answered = messages.some(msg => msg.from === myPubkey); // no stranger any more
  const { peer, retry } = usePeerRelays(peerPubkey);
  const [chosen, setChosen] = useState<DmProtocol | null>(null);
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

  const handleSend = useCallback(async () => {
    const content = attached ? withQuote(text, quoteOf(attached)) : text.trim();
    if (!content || sending || !peer || !path || path === 'ask') return;
    setSending(true);
    setError('');
    setNotice('');
    try {
      const copySaved = await sendDM(peerPubkey, content, path, peer);
      setText('');
      setAttached(null);
      if (!copySaved) setNotice('Sent. None of your relays kept your own copy, so it disappears here when you close Nostru.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Send failed');
    } finally {
      setSending(false);
    }
  }, [text, attached, sending, sendDM, peerPubkey, path, peer]);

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
            <MessageBubble key={msg.id} msg={msg} isMine={msg.from === myPubkey} trusted={answered} />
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
        {attached && <div className="mb-2"><QuotedPost event={attached} onRemove={() => setAttached(null)} removeLabel="Do not send it" /></div>}
        <div className="flex items-end gap-2">
          <textarea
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
      </div>
    </div>
  );
}
