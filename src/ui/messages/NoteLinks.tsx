import { createContext, useContext } from 'react';
import { cutAtNoteLinks } from '../../core/dm/links';

// Where [[a name]] in a note leads. null: outside of the notes it is only text.
export const NoteLinkContext = createContext<{ has: (name: string) => boolean; open: (name: string) => void } | null>(null);

export function NoteWords({ text }: { text: string }) {
  const links = useContext(NoteLinkContext);
  if (!links || !text.includes('[[')) return <>{text}</>;
  return (
    <>
      {cutAtNoteLinks(text).map((piece, i) => {
        if (i % 2 === 0) return piece;
        const there = links.has(piece);
        return (
          <button key={i} type="button" onClick={() => links.open(piece)} title={there ? 'Open this note' : 'No note starts with these words yet. Press to write it.'}
            className={`text-accent hover:underline ${there ? '' : 'underline decoration-dashed opacity-80'}`}>{piece}</button>
        );
      })}
    </>
  );
}
