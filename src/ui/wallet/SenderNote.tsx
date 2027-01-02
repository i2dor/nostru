// What there is to know about the sender of a zap that hides them
export function SenderNote({ note, ask }: { note: string; ask: (() => void) | null }) {
  if (!note) return null;
  return (
    <p className="text-xs text-zinc-400">
      {note}{' '}
      {ask && <button type="button" onClick={e => { e.stopPropagation(); ask(); }} className="text-accent hover:underline">See who sent it</button>}
    </p>
  );
}
