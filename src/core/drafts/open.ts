// A draft that somebody is writing in must not change under their hands, whatever another computer sends. Each window says
// which ones it has open, by a lock with the name of the draft.
const START = 'nostru:draft:';
export const DRAFT_CLOSED = 'nostru:draft-closed';

export function holdDraft(id: string): () => void {
  let free = () => {};
  const held = new Promise<void>(resolve => { free = resolve; });
  void navigator.locks.request(START + id, { mode: 'shared' }, () => held).catch(() => { /* then only the date decides */ });
  return () => {
    free();
    window.dispatchEvent(new Event(DRAFT_CLOSED));
  };
}

// Whether more than one window has it open, this one included
export async function isOpenTwice(id: string): Promise<boolean> {
  const { held = [] } = await navigator.locks.query();
  return held.filter(({ name }) => name === START + id).length > 1;
}

export async function openDrafts(): Promise<Set<string>> {
  const { held = [] } = await navigator.locks.query();
  return new Set(held.flatMap(({ name = '' }) => (name.startsWith(START) ? [name.slice(START.length)] : [])));
}
