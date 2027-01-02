import { useState } from 'react';
import { nameOf, type Shared } from '../../core/dm/shared';
import { InvoiceCard } from '../components/InvoiceCard';
import { Lightbox } from '../components/Lightbox';
import { EmbeddedAddress, EmbeddedNote } from '../components/NoteCard';
import { PrivateContext } from '../feed/near';
import { GroupInvite } from './GroupInvite';

function SentPicture({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  const [large, setLarge] = useState(false);
  if (failed) return <a href={url} target="_blank" rel="noopener noreferrer" className="text-xs text-accent hover:underline break-all">{url}</a>;
  return (
    <>
      <button type="button" onClick={() => setLarge(true)} aria-label="Show the picture larger" className="block max-w-full cursor-zoom-in">
        <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="rounded-xl max-h-72 max-w-full object-contain" />
      </button>
      {large && <Lightbox pictures={[{ urls: [url] }]} at={0} onClose={() => setLarge(false)} />}
    </>
  );
}

// What came with a private message. Pictures tell their server who looks at them, so what a stranger sent waits for a click.
export function SharedItems({ items, trusted }: { items: Shared[]; trusted: boolean }) {
  const [shown, setShown] = useState(false);
  if (!trusted && !shown && items.some(item => item.type !== 'invoice' && item.type !== 'group')) {
    return (
      <p className="rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 py-2 text-xs text-zinc-500">
        This message came with {nameOf(items)}.{' '}
        <button type="button" onClick={() => setShown(true)} className="text-accent hover:underline">Show</button>
      </p>
    );
  }
  return (
    <PrivateContext.Provider value={true}>
      {items.map((item, i) => item.type === 'event' ? <EmbeddedNote key={i} eventId={item.id} author={item.author} />
        : item.type === 'address' ? <EmbeddedAddress key={i} identifier={item.identifier} pubkey={item.pubkey} ndkKind={item.kind} />
        : item.type === 'invoice' ? <InvoiceCard key={i} code={item.code} />
        : item.type === 'group' ? <GroupInvite key={i} link={item.link} />
        : <SentPicture key={i} url={item.url} />)}
    </PrivateContext.Provider>
  );
}
