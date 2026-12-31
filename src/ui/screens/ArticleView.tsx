import { useCallback, useMemo, useState } from 'react';
import { IconAlertTriangle } from '@tabler/icons-react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { warningOf } from '../../core/events/media';
import { Lightbox, type Shown } from '../components/Lightbox';
import { useProfile } from '../feed/hooks';
import { useFeedRules } from '../feed/rules';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { exactTime } from '../../core/time';
import { articleHtml, plainArticle } from '../../core/events/article';

function getTag(event: NDKEvent, name: string): string {
  return event.tags.find(t => t[0] === name)?.[1] ?? '';
}

export function ArticleView({ event }: { event: NDKEvent }) {
  const profile = useProfile(event.pubkey);
  const name = profile?.displayName ?? profile?.name ?? truncateNpub(encodePubkey(event.pubkey));
  const picture = profile?.picture;

  const title = getTag(event, 'title') || 'Untitled';
  const { sensitive } = useFeedRules();
  const [revealed, setRevealed] = useState(false);
  const warning = sensitive === 'show' || revealed ? null : warningOf(event.tags, event.content);
  const image = warning ? '' : getTag(event, 'image');
  const publishedAt = getTag(event, 'published_at');
  const ts = publishedAt ? parseInt(publishedAt, 10) : (event.created_at ?? 0);

  const html = useMemo(() => articleHtml(event.content ?? ''), [event.content]);

  const [lightbox, setLightbox] = useState<{ pictures: Shown[]; at: number } | null>(null);
  const closePicture = useCallback(() => setLightbox(null), []);
  // A picture that is a link stays a link
  const openPicture = (e: React.MouseEvent<HTMLDivElement>) => {
    const clicked = e.target;
    if (!(clicked instanceof HTMLImageElement) || clicked.closest('a')) return;
    const all = Array.from(e.currentTarget.querySelectorAll('img')).filter(img => !img.closest('a'));
    setLightbox({ pictures: all.map(img => ({ urls: [img.src], alt: img.alt || undefined })), at: all.indexOf(clicked) });
  };

  return (
    <div className="h-full overflow-y-auto">
      {image && (
        <img
          src={image}
          alt=""
          className="w-full max-h-48 object-cover"
          onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
        />
      )}

      <div className="px-4 py-4 space-y-3 border-b border-zinc-100 dark:border-zinc-800">
        <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight">{title}</h1>

        <div className="flex items-center gap-2">
          {picture && (
            <img src={picture} alt="" className="w-6 h-6 rounded-full object-cover"
              onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
          )}
          <span className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">{name}</span>
          <span className="text-xs text-zinc-300 dark:text-zinc-600">·</span>
          <span className="text-xs text-zinc-400">{exactTime(ts)}</span>
        </div>
      </div>

      {warning ? (
        <div className="m-4 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 space-y-1">
          <p className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 text-xs font-medium">
            <IconAlertTriangle size={13} /> Content warning{warning.reason ? `: ${warning.reason}` : ''}
          </p>
          <button type="button" onClick={() => setRevealed(true)} className="text-xs text-accent hover:underline">Show anyway</button>
        </div>
      ) : html === null ? (
        <div className="space-y-3 px-4 py-4">
          <p className="text-xs text-zinc-400">This article is written in a way that Nostru cannot lay out. Here is its text.</p>
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{plainArticle(event.content)}</p>
        </div>
      ) : <div
        className="px-4 py-4 prose prose-sm prose-zinc dark:prose-invert max-w-none
          prose-headings:font-semibold prose-headings:text-zinc-800 dark:prose-headings:text-zinc-100
          prose-p:text-zinc-700 dark:prose-p:text-zinc-300 prose-p:leading-relaxed
          prose-a:text-accent prose-a:no-underline hover:prose-a:underline
          prose-code:bg-zinc-100 dark:prose-code:bg-zinc-800 prose-code:rounded prose-code:px-1 prose-code:text-xs
          prose-pre:bg-zinc-100 dark:prose-pre:bg-zinc-800 prose-pre:rounded-lg
          prose-blockquote:border-l-accent prose-blockquote:text-zinc-500
          prose-img:rounded-lg prose-img:max-h-[min(var(--tall),80vh)] prose-img:object-contain [&_img]:cursor-zoom-in [&_a_img]:cursor-pointer"
        onClick={openPicture}
        dangerouslySetInnerHTML={{ __html: html }}
      />}
      {lightbox && <Lightbox {...lightbox} onClose={closePicture} />}
    </div>
  );
}
