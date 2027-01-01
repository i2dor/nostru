import { useCallback, useMemo, useState } from 'react';
import { articleHtml, plainArticle } from '../../core/events/article';
import { forPreview, putPreviews } from '../../core/text/pictures';
import { Lightbox, type Shown } from '../components/Lightbox';

// The text of an article with its formatting, the same for readers and for the one who is writing it
// here: pictures that are only on this computer yet
// laidOut: done already, such as a translation
export function ArticleBody({ content, here, laidOut }: { content: string; here?: ReadonlyMap<string, string>; laidOut?: string | null }) {
  const html = useMemo(() => {
    if (laidOut !== undefined) return laidOut;
    const made = articleHtml(here ? forPreview(content, here) : content);
    return made !== null && here ? putPreviews(made, here) : made;
  }, [content, here, laidOut]);
  const [lightbox, setLightbox] = useState<{ pictures: Shown[]; at: number } | null>(null);
  const closePicture = useCallback(() => setLightbox(null), []);
  // A picture that is a link stays a link
  const openPicture = (e: React.MouseEvent<HTMLDivElement>) => {
    const clicked = e.target;
    if (!(clicked instanceof HTMLImageElement) || clicked.closest('a')) return;
    const all = Array.from(e.currentTarget.querySelectorAll('img')).filter(img => !img.closest('a'));
    setLightbox({ pictures: all.map(img => ({ urls: [img.src], alt: img.alt || undefined })), at: all.indexOf(clicked) });
  };
  if (html === null) {
    return (
      <div className="space-y-3 px-4 py-4">
        <p className="text-xs text-zinc-400">This article is written in a way that Nostru cannot lay out. Here is its text.</p>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{plainArticle(content)}</p>
      </div>
    );
  }
  return (
    <>
      <div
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
      />
      {lightbox && <Lightbox {...lightbox} onClose={closePicture} />}
    </>
  );
}
