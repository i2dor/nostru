import { useEffect, useState } from 'react';
import { EMOJIS, findEmojis } from '../../core/emoji/list';
import { getLastEmojis, rememberEmoji } from '../../core/store/emojis';

function Signs({ signs, onPick }: { signs: { sign: string; words?: string }[]; onPick: (emoji: string) => void }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(2rem,1fr))]">
      {signs.map(({ sign, words }) => (
        <button key={sign} type="button" onClick={() => onPick(sign)} title={words} aria-label={words ?? sign}
          className="h-8 rounded text-xl leading-none hover:bg-zinc-100 dark:hover:bg-zinc-800">
          {sign}
        </button>
      ))}
    </div>
  );
}

export function EmojiBox({ onPick }: { onPick: (emoji: string) => void }) {
  const [text, setText] = useState('');
  const [last, setLast] = useState<string[]>([]);
  useEffect(() => { void getLastEmojis().then(setLast); }, []); // the row does not move while one picks several
  const found = findEmojis(text);
  const pick = (emoji: string) => {
    void rememberEmoji(emoji);
    onPick(emoji);
  };
  return (
    <>
      <input value={text} onChange={e => setText(e.target.value)} placeholder="Find an emoji: heart, zap, coffee..." aria-label="Find an emoji"
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (found[0]) pick(found[0].sign); } }}
        className="w-full mb-2 px-2 py-1 text-xs rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent" />
      <div className="max-h-48 overflow-y-auto">
        {text.trim() ? (
          found.length ? <Signs signs={found} onPick={pick} /> : <p className="py-2 text-xs text-zinc-400">No emoji with that word.</p>
        ) : (
          <>
            {last.length > 0 && <><p className="text-[10px] text-zinc-400">Used lately</p><Signs signs={last.map(sign => ({ sign }))} onPick={pick} /></>}
            {EMOJIS.map(({ name, emojis }) => (
              <div key={name}><p className="mt-1 text-[10px] text-zinc-400">{name}</p><Signs signs={emojis} onPick={pick} /></div>
            ))}
          </>
        )}
      </div>
    </>
  );
}
