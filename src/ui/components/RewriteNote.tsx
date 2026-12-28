import { useState } from 'react';

// Nostr has no edit that every app understands: the new text goes out as a new post, then the old one is deleted
export function RewriteNote({ text, onPublish, onCancel }: {
  text: string;
  onPublish: (text: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(text);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const same = value.trim() === text.trim();

  const publish = async () => {
    if (busy || same || !value.trim()) return;
    setBusy(true);
    setError('');
    try {
      await onPublish(value);
    } catch {
      setError('The new version could not be published. The old post is untouched.');
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2" onClick={e => e.stopPropagation()}>
      <textarea
        autoFocus
        value={value}
        disabled={busy}
        onChange={e => setValue(e.target.value)}
        rows={5}
        className="w-full resize-none rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm leading-relaxed outline-none focus:ring-1 focus:ring-accent"
      />
      <p className="text-xs text-zinc-400">The new text is a new post. The old one is deleted, and its likes and replies stay with it.</p>
      {error && <p className="text-xs text-red-500">{error}</p>}
      <div className="flex items-center justify-end gap-3">
        <button type="button" onClick={onCancel} disabled={busy} className="text-xs text-zinc-500 hover:underline disabled:opacity-50">Cancel</button>
        <button
          type="button"
          onClick={() => void publish()}
          disabled={busy || same || !value.trim()}
          className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent/90 disabled:opacity-50"
        >
          {busy ? 'Publishing...' : 'Publish and delete the old one'}
        </button>
      </div>
    </div>
  );
}
