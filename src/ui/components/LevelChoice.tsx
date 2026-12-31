import { chooseLevel, isInLevel, keepInMenu, LEVEL_NAMES, LEVELS, PLACES, type Level } from '../../core/store/level';
import { useView } from '../context/GoContext';
import { PLACE_LOOKS } from './MoreMenu';
import { Switch } from './Switch';

export const LEVEL_ABOUT: Record<Level, string> = {
  simple: 'The feed, notifications, messages and search. You write with pictures and emojis.',
  standard: 'Also lives, notes to yourself, your wallet, polls, posts for later, articles and filters.',
  genius: 'Everything in sight: also saved posts and drafts in the menu, feeds made by services, and all the settings.',
};

export function LevelChoice({ wide = false }: { wide?: boolean }) {
  const view = useView();
  if (!view) return null;
  return (
    <div role="radiogroup" aria-label="How much you see" className={wide ? 'grid gap-3 md:grid-cols-3' : 'space-y-2'}>
      {LEVELS.map(level => {
        const on = view.level === level;
        return (
          <button key={level} type="button" role="radio" aria-checked={on} onClick={() => { if (!on) void chooseLevel(level); }}
            className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${on ? 'border-accent bg-accent/5' : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-700 dark:hover:border-zinc-600'}`}>
            <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${on ? 'border-accent' : 'border-zinc-300 dark:border-zinc-600'}`}>
              {on && <span className="h-2 w-2 rounded-full bg-accent" />}
            </span>
            <span>
              <span className="block text-sm font-medium">{LEVEL_NAMES[level]}</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{LEVEL_ABOUT[level]}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function LevelSettings() {
  const view = useView();
  if (!view) return null;
  const others = PLACES.filter(p => !isInLevel(p, view.level));
  return (
    <section className="space-y-4 px-4 py-4">
      <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
        This changes what stands in sight, not what Nostru can do. The rest is under <strong>More</strong>, and <strong>Search</strong> finds
        every function by its name. What people send you always shows.
      </p>
      <LevelChoice />
      {others.length > 0 && (
        <div>
          <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-400">Also in your menu</h2>
          {others.map(p => <Switch key={p} on={view.kept.includes(p)} label={PLACE_LOOKS[p].label} onChange={on => void keepInMenu(p, on)} />)}
        </div>
      )}
    </section>
  );
}
