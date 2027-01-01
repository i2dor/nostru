import { blocksOf, spansOf, type Block } from '../../core/text/simple';
import { NoteWords } from '../messages/NoteLinks';

export function Words({ text }: { text: string }) {
  return (
    <>
      {spansOf(text).map(({ text: words, bold, italic, strike, code, href }, i) => {
        const look = [bold && 'font-semibold', italic && 'italic', strike && 'line-through', code && 'rounded bg-zinc-100 px-1 font-mono text-[0.9em] dark:bg-zinc-800'].filter(Boolean).join(' ');
        if (href) return <a key={i} href={href} target="_blank" rel="noopener noreferrer" title={href} className={`text-accent hover:underline ${words === href ? 'break-all' : ''} ${look}`}>{words}</a>;
        return look ? <span key={i} className={look}>{code ? words : <NoteWords text={words} />}</span> : <NoteWords key={i} text={words} />;
      })}
    </>
  );
}

const DEEP = ['', 'pl-4', 'pl-8', 'pl-12'];

// A note with its formatting. onTick: without it nobody can tick here.
export function SimpleText({ text, most, onTick }: { text: string; most?: number; onTick?: (task: number) => void }) {
  const blocks = blocksOf(text);
  const show = (block: Block, i: number) => {
    switch (block.kind) {
      case 'heading':
        return <p key={i} role="heading" aria-level={block.level + 2} className={`font-semibold ${block.level === 1 ? 'text-base' : ''} ${i > 0 ? 'mt-1.5' : ''}`}><Words text={block.text} /></p>;
      case 'item':
        return <div key={i} className={`flex gap-2 ${DEEP[block.deep]}`}><span className="shrink-0 text-zinc-400">{block.sign}</span><span className="min-w-0 flex-1 whitespace-pre-wrap"><Words text={block.text} /></span></div>;
      case 'task':
        return (
          <div key={i} className="flex items-start gap-2">
            <input type="checkbox" checked={block.done} disabled={!onTick} onChange={() => onTick?.(block.task)} aria-label={block.text} className="mt-1.5 shrink-0 accent-accent" />
            <span className={`min-w-0 flex-1 ${block.done ? 'text-zinc-400 line-through' : ''}`}><Words text={block.text} /></span>
          </div>
        );
      case 'quote': return <p key={i} className="min-h-[1.6em] whitespace-pre-wrap border-l-2 border-accent/60 pl-2 text-zinc-500 dark:text-zinc-400"><Words text={block.text} /></p>;
      case 'code': return <pre key={i} className="my-1 overflow-x-auto rounded-lg bg-zinc-100 px-2.5 py-2 font-mono text-xs dark:bg-zinc-800">{block.text}</pre>;
      case 'line': return <hr key={i} className="my-2 border-zinc-200 dark:border-zinc-700" />;
      default: return <p key={i} className="min-h-[1.6em] whitespace-pre-wrap"><Words text={block.text} /></p>;
    }
  };
  return <div className="break-words text-sm leading-relaxed">{(most === undefined ? blocks : blocks.slice(0, most)).map(show)}</div>;
}
