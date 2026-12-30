import { useState } from 'react';
import { IconPlus, IconX } from '@tabler/icons-react';
import { readWord, SENSITIVE, SORTS, type FeedRules, type Sensitive, type Sort } from '../../core/feed/rules';
import { setFeedRules } from '../../core/store/feedRules';
import { useFeedRules } from '../feed/rules';

const SENSITIVE_TEXT: Record<Sensitive, { label: string; about: string }> = {
  cover: { label: 'Cover', about: 'They wait behind Show anyway, and their pictures are not loaded until then.' },
  hide: { label: 'Hide', about: 'The feeds leave them out. On a profile, in an open post and in Search they stay covered.' },
  show: { label: 'Show', about: 'They look like any other post.' },
};

const SORT_TEXT: Record<Sort, string> = {
  posts: 'Posts', media: 'Pictures and videos', answers: 'Answers', reposts: 'Reposts', polls: 'Polls', highlights: 'Highlights', articles: 'Articles',
};

const HEAD = 'text-xs font-medium text-zinc-600 dark:text-zinc-300';
const chip = (on: boolean) => `rounded-full px-3 py-1 text-xs transition-colors ${
  on ? 'bg-accent text-white' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'}`;

export const filtersOn = (rules: FeedRules) => rules.sensitive === 'hide' || rules.words.length > 0 || rules.off.length > 0;

export function FeedFilters() {
  const rules = useFeedRules();
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');

  const save = async (patch: Partial<FeedRules>): Promise<boolean> => {
    setError('');
    try {
      await setFeedRules(patch);
      return true;
    } catch {
      setError('This could not be saved.');
      return false;
    }
  };

  // Several at once, with commas between them
  const add = async () => {
    const words = typed.split(',').map(readWord).filter(Boolean);
    if (words.length === 0) { if (typed.trim()) setError('Write a word or a #hashtag.'); return; }
    if (await save({ words: [...rules.words, ...words] })) setTyped('');
  };

  const toggle = (sort: Sort) => {
    const off = rules.off.includes(sort) ? rules.off.filter(s => s !== sort) : [...rules.off, sort];
    if (off.length === SORTS.length) { setError('Leave at least one of them on.'); return; }
    void save({ off });
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <p className={HEAD}>Show in Following and Global</p>
        <div className="flex flex-wrap gap-1.5">
          {SORTS.map(sort => (
            <button key={sort} type="button" aria-pressed={!rules.off.includes(sort)} onClick={() => toggle(sort)} className={chip(!rules.off.includes(sort))}>
              {SORT_TEXT[sort]}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className={HEAD}>Hide posts with these words or #hashtags</p>
        <form onSubmit={e => { e.preventDefault(); void add(); }} className="flex gap-2">
          <input
            value={typed}
            onChange={e => { setTyped(e.target.value); setError(''); }}
            placeholder="word, two words, #hashtag, politic*"
            aria-label="Words to hide"
            className="min-w-0 flex-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 px-3 py-1.5 text-sm focus:outline-none placeholder:text-zinc-400"
          />
          <button type="submit" disabled={!typed.trim()} className="flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent/90 disabled:opacity-50">
            <IconPlus size={13} /> Add
          </button>
        </form>
        {rules.words.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {rules.words.map(word => (
              <span key={word} className="flex max-w-full items-center gap-1 rounded-full bg-zinc-100 dark:bg-zinc-800 py-1 pl-3 pr-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                <span className="truncate">{word}</span>
                <button type="button" onClick={() => void save({ words: rules.words.filter(w => w !== word) })} aria-label={`Stop hiding ${word}`} className="text-zinc-400 hover:text-red-500">
                  <IconX size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
        <p className="text-xs text-zinc-400">Whole words, capitals and accents do not matter. With * at the end, every ending counts. Your own posts always stay.</p>
      </div>

      <div className="space-y-1.5">
        <p className={HEAD}>Sensitive posts (NSFW)</p>
        <div className="flex gap-1.5">
          {SENSITIVE.map(choice => (
            <button key={choice} type="button" aria-pressed={rules.sensitive === choice} onClick={() => void save({ sensitive: choice })} className={chip(rules.sensitive === choice)}>
              {SENSITIVE_TEXT[choice].label}
            </button>
          ))}
        </div>
        <p className="text-xs text-zinc-400">
          {SENSITIVE_TEXT[rules.sensitive].about} Nostru goes by what the author says, with a content warning or a hashtag such as #nsfw. It does not look at the pictures.
        </p>
      </div>
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
