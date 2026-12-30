import { useCallback, useEffect, useRef, useState } from 'react';
import { EmptyState, Spinner } from './EventCard';

const STEP = 30;
const MAX_ROUNDS = 8;

// How many posts of a long list are drawn, since each one also asks for its likes and answers
export function useShown(): [shown: number, more: () => void, first: () => void] {
  const [shown, setShown] = useState(STEP);
  return [shown, useCallback(() => setShown(n => n + STEP), []), useCallback(() => setShown(STEP), [])];
}

// The end of a list of posts. Shows more of them, and gets older ones, as soon as the reader comes near.
// Someone who mostly replies can have few posts in thousands, so after some rounds with little to show it asks first.
export function OlderPosts({ have, shown, busy, over, empty, onShow, onLoad }: {
  have: number; shown: number; busy: boolean; over: boolean; empty: string; onShow: () => void; onLoad: () => void;
}) {
  const end = useRef<HTMLDivElement>(null);
  const rounds = useRef({ have: 0, count: 0 });
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || (shown >= have && (busy || over))) return;
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      if (shown < have) { onShow(); return; }
      if (have - rounds.current.have >= 10) rounds.current = { have, count: 0 };
      if (++rounds.current.count > MAX_ROUNDS) setPaused(true);
      else onLoad();
    }, { root: end.current!.closest('.overflow-y-auto'), rootMargin: '800px' });
    watch.observe(end.current!);
    return () => watch.disconnect();
  }, [paused, busy, over, have, shown, onShow, onLoad]);

  return (
    <div ref={end}>
      {shown >= have && (over ? (
        have > 0 ? <p className="text-center text-zinc-400 text-sm py-8">No older posts on the relays.</p> : <EmptyState text={empty} />
      ) : paused ? (
        <button
          onClick={() => { rounds.current = { have, count: 0 }; setPaused(false); }}
          className="block mx-auto my-6 text-sm text-accent hover:underline"
        >
          Look for older posts
        </button>
      ) : <Spinner />)}
    </div>
  );
}
