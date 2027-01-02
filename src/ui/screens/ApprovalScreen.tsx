import { useEffect, useState } from 'react';
import { IconAlertTriangle, IconCheck, IconShieldCheck, IconShieldX } from '@tabler/icons-react';
import { actionLabel, canRemember, isPlainHttp } from '../../core/nip07/policy';
import type { ApprovalResult, PendingApproval } from '../../core/nip07/types';
import { encodePubkey, truncateNpub } from '../../core/keys';
import { followLooks } from '../../core/store/theme';

const dateOf = (at: number) => { const date = new Date(at * 1000); return Number.isNaN(date.getTime()) ? String(at) : date.toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' }); };
const FIRST_LINES = 12;
const FIRST_LETTERS = 600;
const FIRST_TAGS = 40;
const ARM_DELAY_MS = 700; // windows can follow each other: a double click must not approve the next one

export function ApprovalScreen() {
  const [pending, setPending] = useState<PendingApproval | null>(null);
  const [loading, setLoading] = useState(true);
  const [remember, setRemember] = useState(false);
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState('');
  const [whole, setWhole] = useState(false);
  const [allTags, setAllTags] = useState(false);

  useEffect(() => {
    const requestId = new URLSearchParams(location.search).get('requestId');
    if (!requestId) { setLoading(false); return; }
    const key = `nip07-pending-${requestId}`;
    void chrome.storage.session.get(key).then(data => {
      const request = data[key] as PendingApproval | undefined;
      if (request) {
        setPending(request);
        setRemember(request.action === 'identity' && !isPlainHttp(request.origin));
      }
      setLoading(false);
    });
  }, []);

  useEffect(() => followLooks(), []);

  useEffect(() => {
    if (!pending) return;
    let timer: ReturnType<typeof setTimeout>;
    // Also each time the window comes to the front, since a page can choose the moment when it does
    const arm = () => { clearTimeout(timer); setArmed(false); timer = setTimeout(() => setArmed(true), ARM_DELAY_MS); };
    arm();
    window.addEventListener('focus', arm);
    return () => { clearTimeout(timer); window.removeEventListener('focus', arm); };
  }, [pending]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-white dark:bg-zinc-950">
        <div className="w-5 h-5 rounded-full border-2 border-accent border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!pending) {
    return (
      <div className="flex h-screen items-center justify-center bg-white dark:bg-zinc-950 text-zinc-400 text-sm">
        Invalid or expired request
      </div>
    );
  }

  const { origin, pubkey, action, preview } = pending;
  const plainHttp = isPlainHttp(origin);
  const reads = action === 'decrypt';
  const rememberable = canRemember(action) && !plainHttp;
  const tags = preview.tags ?? [];
  const text = (preview.content ?? '').trim();
  // The start alone, so that a long text cannot push the rest out of sight
  const start = text.split('\n').slice(0, FIRST_LINES).join('\n').slice(0, FIRST_LETTERS);
  const tagCount = (preview.tags?.length ?? 0) + (preview.moreTags ?? 0);

  async function respond(approved: boolean) {
    if (!pending) return;
    setArmed(false);
    const answer: ApprovalResult = {
      type: 'nip07-approval-result', requestId: pending.requestId, approved, remember: rememberable && remember && (approved || !reads),
    };
    const reply = await chrome.runtime.sendMessage(answer).catch(() => null) as { result?: boolean } | null;
    if (reply?.result) window.close();
    else { setError('Could not save your answer. Try again.'); setArmed(true); }
  }

  return (
    <div className="flex flex-col h-screen bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 p-5 gap-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center shrink-0">
          <IconShieldCheck size={20} className="text-accent" />
        </div>
        <div className="min-w-0">
          <p className="font-medium text-sm break-all">{origin}</p>
          <p className="text-xs text-zinc-400 font-mono">asks as {truncateNpub(encodePubkey(pubkey))}</p>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto bg-zinc-50 dark:bg-zinc-900 rounded-xl p-4 space-y-2">
        <p className="text-sm font-medium">{actionLabel(action)}</p>
        {reads && !plainHttp && (
          <p className="flex gap-1.5 text-xs text-amber-600 dark:text-amber-400">
            <IconAlertTriangle size={14} className="shrink-0" />
            With a tick below, the site can read all your private messages until the hour is over or Nostru locks.
          </p>
        )}
        {plainHttp && (
          <p className="flex gap-1.5 text-xs text-amber-600 dark:text-amber-400">
            <IconAlertTriangle size={14} className="shrink-0" />
            This page is not secure (http). Someone on the same network could change what it asks.
          </p>
        )}
        {preview.peer && (
          <p className="text-xs text-zinc-500 font-mono">with {truncateNpub(encodePubkey(preview.peer))}</p>
        )}
        {preview.at !== undefined && <p className="text-xs text-amber-600 dark:text-amber-400">It would carry another date: {dateOf(preview.at)}</p>}
        {preview.facts?.map(([label, value]) => (
          <p key={label + value} className="text-xs break-all"><span className="text-zinc-400">{label}:</span> <strong className="font-medium">{value}</strong></p>
        ))}
        {(text || tagCount > 0) && (
          <p className="text-xs text-zinc-400">
            {[text && `${(preview.letters ?? text.length).toLocaleString()} letters`, tagCount > 0 && (tagCount === 1 ? '1 tag' : `${tagCount} tags`)].filter(Boolean).join(', ')}
          </p>
        )}
        {text && (
          <p className="text-xs text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap break-words">
            {whole ? text : start}{!whole && start.length < text.length ? '...' : ''}{whole && preview.cut ? '... (cut, the full text is longer)' : ''}
          </p>
        )}
        {!whole && start.length < text.length && (
          <button type="button" onClick={() => setWhole(true)} className="text-xs text-accent hover:underline">Show all of the text</button>
        )}
        {(allTags ? tags : tags.slice(0, FIRST_TAGS)).map((tag, i) => (
          <p key={i} className="text-[11px] text-zinc-500 font-mono break-all">{tag}</p>
        ))}
        {!allTags && tags.length > FIRST_TAGS && <button type="button" onClick={() => setAllTags(true)} className="text-xs text-accent hover:underline">{preview.moreTags ? `Show the first ${tags.length.toLocaleString()} of ${tagCount.toLocaleString()} tags` : `Show all ${tagCount} tags`}</button>}
        {!!preview.moreTags && (allTags || tags.length <= FIRST_TAGS) && <p className="text-xs text-zinc-400">and {preview.moreTags} more tags</p>}
      </div>

      {rememberable ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={remember}
          onClick={() => setRemember(r => !r)}
          className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300"
        >
          <span className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 ${remember ? 'bg-accent border-accent text-white' : 'border-zinc-300 dark:border-zinc-600'}`}>
            {remember && <IconCheck size={12} />}
          </span>
          {reads ? 'Let this site read private messages for an hour' : 'Remember this answer for this site and this action'}
        </button>
      ) : (
        <p className="text-xs text-zinc-400">{plainHttp ? 'Nostru asks every time on a page that is not secure.' : 'Nostru asks every time before this action.'}</p>
      )}

      {error && <p className="text-xs text-red-500">{error}</p>}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!armed}
          onClick={() => void respond(false)}
          className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors"
        >
          <IconShieldX size={15} />
          Deny
        </button>
        <button
          type="button"
          disabled={!armed}
          onClick={() => void respond(true)}
          className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-accent text-white text-sm font-medium hover:bg-accent/90 disabled:opacity-50 transition-colors"
        >
          <IconShieldCheck size={15} />
          Allow
        </button>
      </div>
    </div>
  );
}
