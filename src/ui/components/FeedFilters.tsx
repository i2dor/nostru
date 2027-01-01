import { useState } from 'react';
import { IconPlus, IconX } from '@tabler/icons-react';
import { readWord, SENSITIVE, SORTS, type FeedRules, type Sensitive, type Sort } from '../../core/feed/rules';
import { setFeedRules } from '../../core/store/feedRules';
import { useFeedRules } from '../feed/rules';
import { Button, Pick, Segmented } from './parts';

const SENSITIVE_TEXT: Record<Sensitive, { label: string; about: string }> = {
  cover: { label: 'Cover', about: 'They wait behind Show anyway, and their pictures are not loaded until then.' },
  hide: { label: 'Hide', about: 'The feeds leave them out. On a profile, in an open post and in Search they stay covered.' },
  show: { label: 'Show', about: 'They look like any other post.' },
};

const SORT_TEXT: Record<Sort, string> = {
  posts: 'Posts', media: 'Pictures and videos', answers: 'Answers', reposts: 'Reposts', polls: 'Polls', highlights: 'Highlights', articles: 'Articles',
};

const HEAD = 'text-xs font-medium text-zinc-600 dark:text-zinc-300';

export const filtersOn = (rules: FeedRules) => rules.sensitive === 'hide' || rules.words.length > 0 || rules.off.length > 0;

function useRules() {
  const rules = useFeedRules();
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
  return { rules, save, error, setError };
}

// The words and #hashtags that hide a post, also in Settings next to the people who are blocked or muted
export function HiddenWords() {
  const { rules, save, error, setError } = useRules();
  const [typed, setTyped] = useState('');

  // Several at once, with commas between them
  const add = async () => {
    const words = typed.split(',').map(readWord).filter(Boolean);
    if (words.length === 0) { if (typed.trim()) setError('Write a word or a #hashtag.'); return; }
    if (await save({ words: [...rules.words, ...words] })) setTyped('');
  };

  return (
    <div className="space-y-1.5">
      <form onSubmit={e => { e.preventDefault(); void add(); }} className="flex gap-2">
        <input
          value={typed}
          onChange={e => { setTyped(e.target.value); setError(''); }}
          placeholder="word, two words, #hashtag, politic*"
          aria-label="Words to hide"
          className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-transparent px-3 py-1.5 text-sm focus:border-accent focus:outline-none placeholder:text-zinc-400 dark:border-zinc-700"
        />
        <Button type="submit" look="main" disabled={!typed.trim()}><IconPlus size={13} /> Add</Button>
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
      <p className="text-xs text-zinc-400">They hide posts in the feeds and in Live. Whole words, capitals and accents do not matter. With * at the end, every ending counts. Your own posts always stay.</p>
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

// words: false where they stand on a screen of their own
export function FeedFilters({ words = true }: { words?: boolean }) {
  const { rules, save, error, setError } = useRules();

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
            <Pick key={sort} on={!rules.off.includes(sort)} onClick={() => toggle(sort)}>{SORT_TEXT[sort]}</Pick>
          ))}
        </div>
      </div>

      {words && (
        <div className="space-y-1.5">
          <p className={HEAD}>Hide posts with these words or #hashtags</p>
          <HiddenWords />
        </div>
      )}

      <div className="space-y-1.5">
        <p className={HEAD}>Sensitive posts (NSFW)</p>
        <div className="flex"><Segmented label="Sensitive posts" options={SENSITIVE.map(choice => [choice, SENSITIVE_TEXT[choice].label] as const)} value={rules.sensitive} onChange={choice => void save({ sensitive: choice })} /></div>
        <p className="text-xs text-zinc-400">
          {SENSITIVE_TEXT[rules.sensitive].about} Nostru goes by what the author says, with a content warning or a hashtag such as #nsfw. It does not look at the pictures.
        </p>
      </div>
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
