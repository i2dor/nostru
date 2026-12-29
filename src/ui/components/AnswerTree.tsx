import { useState } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import { countAnswers, type Branch } from '../../core/events/tree';
import { NoteCard } from './NoteCard';

const DEEPEST = 4; // further in there is no room left for the words

function Talk({ branch, depth }: { branch: Branch<NDKEvent>; depth: number }) {
  const [closed, setClosed] = useState(false);
  const count = countAnswers(branch);
  return (
    <div>
      <NoteCard event={branch.event} hidePage />
      {count > 0 && (
        <div className={depth < DEEPEST ? 'ml-4 border-l-2 border-accent/40' : ''}>
          <button type="button" onClick={() => setClosed(c => !c)} aria-expanded={!closed}
            className="block w-full px-4 py-1 text-left text-xs text-zinc-400 hover:text-accent transition-colors">
            {closed ? `Show ${count === 1 ? '1 answer' : `${count} answers`}` : count === 1 ? 'Hide the answer' : `Hide the ${count} answers`}
          </button>
          {!closed && <AnswerTree branches={branch.answers} depth={depth + 1} />}
        </div>
      )}
    </div>
  );
}

// Posts with their answers under them, each a step further in
export function AnswerTree({ branches, depth = 0 }: { branches: Branch<NDKEvent>[]; depth?: number }) {
  return <>{branches.map(branch => <Talk key={branch.event.id} branch={branch} depth={depth} />)}</>;
}
