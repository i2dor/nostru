import type { Following } from '../feed/useFollowing';

export function FollowButton({ following: { isFollowing, busy, uncertain, toggle, retry } }: { following: Following }) {
  if (uncertain) return <button type="button" onClick={retry} className="shrink-0 pt-1.5 text-xs text-accent hover:underline">Look again</button>;
  return (
    <button type="button" onClick={() => void toggle()} disabled={busy || isFollowing === null}
      className={`shrink-0 px-3 py-1 text-xs font-medium rounded-full border transition-colors disabled:opacity-50 ${
        isFollowing ? 'border-zinc-300 dark:border-zinc-600 text-zinc-500 hover:border-red-400 hover:text-red-500' : 'bg-accent border-accent text-white hover:bg-accent/90'}`}>
      {isFollowing ? 'Following' : 'Follow'}
    </button>
  );
}
