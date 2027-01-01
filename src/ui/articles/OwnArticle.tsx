import { useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import { addressOf } from '../../core/events/deletion';
import { fetchLatestEvent } from '../../core/events/fetch';
import { publishDeletion, relaysHolding } from '../../core/events/publish';
import { ARTICLE_KIND } from '../../core/events/longform';
import { addDeletedNote } from '../../core/store/deletedNotes';
import { useNav } from '../context/NavContext';
import { useQuote } from '../context/QuoteContext';
import { useArticles } from './hooks';

const action = 'text-accent hover:underline disabled:opacity-40';

// Under the title of an article of one's own
export function OwnArticle({ event }: { event: NDKEvent }) {
  const { ndk } = useNDK();
  const { push, pop } = useNav();
  const quote = useQuote();
  const { all } = useArticles();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const address = addressOf(event);

  // What was begun comes first, then the newest version that the relays have
  const edit = async () => {
    if (!ndk || busy) return;
    setBusy(true);
    try {
      const begun = (await all().catch(() => [])).find(d => d.of && addressOf(d.of) === address);
      if (begun) { push({ view: 'write-article', draft: begun }); return; }
      const identifier = event.tags.find(t => t[0] === 'd')?.[1] ?? '';
      const found = await fetchLatestEvent(ndk, { kinds: [ARTICLE_KIND as number], authors: [event.pubkey], '#d': [identifier] });
      const newest = found.status === 'found' && (found.event.created_at ?? 0) > (event.created_at ?? 0) ? found.event : event;
      push({ view: 'write-article', event: newest, unsure: found.status === 'uncertain' });
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!ndk || busy) return;
    setBusy(true);
    setError('');
    try {
      await publishDeletion(ndk, event.id, ARTICLE_KIND, relaysHolding(ndk, event), address);
      await addDeletedNote(event.pubkey, event.id);
      pop();
    } catch {
      setError('The article could not be deleted. Try again.');
      setBusy(false);
    }
  };
  return (
    <div className="space-y-1 text-xs">
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <button type="button" disabled={busy || !ndk} onClick={() => void edit()} className={action}>{busy && !asking ? 'Looking for the newest version...' : 'Edit'}</button>
        {quote && <button type="button" disabled={busy} onClick={() => quote(event)} className={action}>Write a post about it</button>}
        {asking ? (
          <span className="flex flex-wrap gap-3">
            <span>Delete this article? Nostru asks all relays to, but some may keep it.</span>
            <button type="button" disabled={busy} onClick={() => void remove()} className="text-red-500 hover:underline disabled:opacity-40">Delete</button>
            <button type="button" disabled={busy} onClick={() => setAsking(false)} className="text-zinc-400 hover:underline">Keep it</button>
          </span>
        ) : <button type="button" disabled={busy || !ndk} onClick={() => setAsking(true)} className="text-zinc-400 hover:text-red-500 disabled:opacity-40">Delete</button>}
      </div>
      {error && <p role="alert" className="text-red-500">{error}</p>}
    </div>
  );
}
