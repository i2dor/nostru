import { useMemo, useRef, useState } from 'react';
import { IconAlertTriangle } from '@tabler/icons-react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { clientOf } from '../../core/events/client';
import { articleHtml, plainArticle } from '../../core/events/article';
import { safeUrl, warningOf } from '../../core/events/media';
import { asArticle, readArticle, translateArticle } from '../../core/translate/translateArticle';
import { useTranslated } from '../translate/useTranslated';
import { ArticleBody } from '../articles/ArticleBody';
import { OwnArticle } from '../articles/OwnArticle';
import { Answers } from '../components/Answers';
import { PostActions, usePostActions } from '../components/PostActions';
import { useAccount } from '../context/AccountContext';
import { useProfile } from '../feed/hooks';
import { useFeedRules } from '../feed/rules';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { withoutMarks } from '../../core/text/simple';
import { exactTime } from '../../core/time';

function getTag(event: NDKEvent, name: string): string {
  return event.tags.find(t => t[0] === name)?.[1] ?? '';
}

export function ArticleView({ event }: { event: NDKEvent }) {
  const { session } = useAccount();
  const own = session.status === 'unlocked' && session.account.pubkey === event.pubkey;
  const profile = useProfile(event.pubkey);
  const name = profile?.displayName ?? profile?.name ?? truncateNpub(encodePubkey(event.pubkey));
  const picture = profile?.picture;

  const titled = getTag(event, 'title');
  const content = event.content ?? '';
  const html = useMemo(() => articleHtml(content), [content]);
  const words = useMemo(() => `${titled}\n${withoutMarks(plainArticle(content.slice(0, 4000)))}`, [titled, content]);
  const { sensitive } = useFeedRules();
  const [revealed, setRevealed] = useState(false);
  const warning = sensitive === 'show' || revealed ? null : warningOf(event.tags, event.content);
  const image = warning ? null : safeUrl(getTag(event, 'image'));
  const publishedAt = getTag(event, 'published_at');
  const client = clientOf(event);
  // One that cannot be laid out stays as it is, and so does what waits behind a warning
  const { text, language, line } = useTranslated(asArticle(titled, html ?? ''), event.pubkey, { near: !own && html !== null && !warning, words, how: translateArticle });
  const shown = text === null ? { title: titled, html } : readArticle(text);
  const actions = usePostActions(event);
  const comments = useRef<HTMLDivElement>(null);
  const ts = publishedAt ? parseInt(publishedAt, 10) : (event.created_at ?? 0);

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
        <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight" lang={text === null ? undefined : language}>{shown.title || 'Untitled'}</h1>

        <div className="flex items-center gap-2">
          {picture && (
            <img src={picture} alt="" className="w-6 h-6 rounded-full object-cover"
              onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
          )}
          <span className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">{name}</span>
          <span className="text-xs text-zinc-300 dark:text-zinc-600">·</span>
          <span className="text-xs text-zinc-400">{exactTime(ts)}{client && ` · via ${client}`}</span>
        </div>
        {line}
        <div className="flex items-center gap-4">
          <PostActions actions={actions} word="Comment" onAnswers={() => comments.current?.scrollIntoView({ behavior: 'smooth' })} />
        </div>
        {actions.error && <button type="button" onClick={actions.clearError} className="text-xs text-red-500">{actions.error}</button>}
        {own && <OwnArticle key={event.id} event={event} />}
      </div>

      {warning ? (
        <div className="m-4 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 space-y-1">
          <p className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 text-xs font-medium">
            <IconAlertTriangle size={13} /> Content warning{warning.reason ? `: ${warning.reason}` : ''}
          </p>
          <button type="button" onClick={() => setRevealed(true)} className="text-xs text-accent hover:underline">Show anyway</button>
        </div>
      ) : <div lang={text === null ? undefined : language}><ArticleBody content={content} laidOut={shown.html} /></div>}

      <div ref={comments} className="border-t border-zinc-100 dark:border-zinc-800">
        <h2 className="px-4 py-2 text-xs font-semibold text-zinc-600 dark:text-zinc-300">Comments</h2>
        <Answers key={event.id} event={event} as="comment" />
      </div>
    </div>
  );
}
