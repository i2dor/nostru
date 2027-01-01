import type { ReactNode } from 'react';
import { IconSparkles } from '@tabler/icons-react';
import { closeNews, invitation, LEVEL_NAMES, NEWS_ID, notNow, stayHere, tryNext, wayBack, type Level, type View } from '../../core/store/level';
import { useGo, type Target } from '../context/GoContext';

// At most three, each with a way to it
const NEWS: { text: string; button: string; target: Target }[] = [
  { text: 'Live and Notes now stand in the menu, with their names.', button: 'Open Live', target: { to: 'place', place: 'live' } },
  { text: 'Choose how much you see: Simple, Standard or Nostr genius.', button: 'Choose', target: { to: 'settings', page: 'level' } },
  { text: 'Search finds functions too: type poll, relays or theme.', button: 'Try it', target: { to: 'place', place: 'search' } },
];

const WHY: Partial<Record<Level, string>> = {
  standard: 'You know your way around now. Standard adds lives, notes to yourself, polls and your wallet.',
  genius: 'You use Nostru a lot. Nostr genius puts everything in sight: saved posts, drafts, feeds made by services and all the settings.',
};
const ADDED: Partial<Record<Level, string>> = {
  standard: 'Live, Notes and Wallet are in the menu now. The plus in a new post has polls, articles and posts for later.',
  genius: 'Saved and Drafts are in the menu now, and Search has feeds made by services.',
};

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="mx-4 my-3 shrink-0 space-y-2.5 rounded-xl border border-accent/40 bg-accent/5 px-3.5 py-3 text-xs">
      <h2 className="flex items-center gap-2 text-sm font-medium"><IconSparkles size={16} className="shrink-0 text-accent" /> {title}</h2>
      {children}
    </section>
  );
}

const MAIN = 'rounded-lg bg-accent px-3 py-1.5 font-medium text-white transition-colors hover:bg-accent/90';
const OTHER = 'px-2 py-1.5 text-zinc-500 transition-colors hover:text-zinc-800 dark:hover:text-zinc-200';

// Above the feed, one at a time: what is new after an update, or the next level when it is time for it
export function ViewCards({ view }: { view: View }) {
  const go = useGo();
  if (!view.news.closed) {
    return (
      <Card title={`New in Nostru ${NEWS_ID}`}>
        <ul className="space-y-1.5">
          {NEWS.map(({ text, button, target }) => (
            <li key={text} className="flex items-baseline justify-between gap-3">
              <span>{text}</span>
              <button type="button" onClick={() => go(target)} className="shrink-0 font-medium text-accent hover:underline">{button}</button>
            </li>
          ))}
        </ul>
        <p className="text-zinc-500 dark:text-zinc-400">The small signs that had no name are under <strong>More</strong> now.</p>
        <button type="button" onClick={() => void closeNews()} className={MAIN}>Got it</button>
      </Card>
    );
  }
  if (view.cameFrom) {
    return (
      <Card title={`You are on ${LEVEL_NAMES[view.level]} now`}>
        <p>{ADDED[view.level]}</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => void stayHere()} className={MAIN}>Keep it</button>
          <button type="button" onClick={() => void wayBack()} className={OTHER}>Go back to {LEVEL_NAMES[view.cameFrom]}</button>
        </div>
      </Card>
    );
  }
  const next = invitation(view);
  if (!next) return null;
  return (
    <Card title={`Try ${LEVEL_NAMES[next]}?`}>
      <p>{WHY[next]} You can go back at any time.</p>
      <div className="flex gap-2">
        <button type="button" onClick={() => void tryNext()} className={MAIN}>Try it</button>
        <button type="button" onClick={() => void notNow()} className={OTHER}>Not now</button>
      </div>
    </Card>
  );
}
