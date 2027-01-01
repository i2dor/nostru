import { useState } from 'react';
import { IconPlus, IconTrash } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { DEFAULT_SERVERS, FILE_SERVERS, MAX_SERVERS, MORE_SERVERS, safeServer, serverName } from '../../core/media/blossom';
import { publishMediaServers, UncertainRelaysError } from '../../core/events/lists';
import { saveMediaServers } from '../../core/store/mediaServers';
import { useMediaServers } from './usePictures';

// Settings: where the pictures of the open account go
export function MediaServersSection({ pubkey }: { pubkey: string }) {
  const { ndk } = useNDK();
  const servers = useMediaServers(pubkey, true);
  const [written, setWritten] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (list: string[]) => {
    setError('');
    setMessage('');
    await saveMediaServers(pubkey, list);
  };

  const add = async (value: string) => {
    if (!servers) return;
    const url = safeServer(value);
    if (!url) setError('Write an address like blossom.example.com');
    else if (servers.includes(url)) setError('Already in the list');
    else {
      await save([...servers, url]);
      setWritten('');
    }
  };

  const publish = async () => {
    if (!ndk || !servers || busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await publishMediaServers(ndk, servers);
      setMessage('The list is published.');
    } catch (err) {
      setError(err instanceof UncertainRelaysError
        ? `Not enough relays answered (${err.responded}/${err.total}). Nothing was published.`
        : 'No relay took the list. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  const others = [...DEFAULT_SERVERS, ...MORE_SERVERS].filter(url => servers && !servers.includes(url));
  const full = (servers?.length ?? 0) >= MAX_SERVERS;

  return (
    <section className="px-4 py-4 border-b border-zinc-100 dark:border-zinc-800">
      <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">Picture servers</h2>
      <p className="text-xs text-zinc-400 mb-2 leading-relaxed">
        Pictures and videos that you post go to all of these (Blossom), so they stay online when one server goes away. Everyone can see them there.
        Files in private messages are encrypted, and most of these refuse such files, so they go to {FILE_SERVERS.slice(0, 2).map(serverName).join(' and ')} instead. A server that you add yourself is asked first.
      </p>
      {!servers && <p className="text-xs text-zinc-400">Looking for your list...</p>}
      <ul className="mb-2">
        {servers?.map(url => (
          <li key={url} className="flex items-center gap-1.5 py-1">
            <span className="flex-1 text-xs font-mono text-zinc-600 dark:text-zinc-400 truncate">{serverName(url)}</span>
            {servers.length > 1 && (
              <button
                onClick={() => void save(servers.filter(other => other !== url))}
                className="text-zinc-300 dark:text-zinc-600 hover:text-red-500 transition-colors shrink-0"
                aria-label={`Remove ${serverName(url)}`}
              >
                <IconTrash size={13} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {servers && !full && (
        <>
          {others.length > 0 && (
            <p className="text-xs text-zinc-400 mb-2">
              Free ones to add:{' '}
              {others.map(url => (
                <button key={url} onClick={() => void add(url)} className="text-accent hover:underline mr-2">{serverName(url)}</button>
              ))}
            </p>
          )}
          <div className="flex gap-2">
            <input
              value={written}
              onChange={e => { setWritten(e.target.value); setError(''); }}
              onKeyDown={e => { if (e.key === 'Enter') void add(written); }}
              placeholder="blossom.example.com"
              aria-label="Address of a picture server"
              className="flex-1 min-w-0 px-2 py-1.5 text-xs font-mono rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent"
            />
            <button
              onClick={() => void add(written)}
              className="px-2 py-1.5 rounded bg-accent text-white text-xs flex items-center gap-1 hover:bg-accent/90 transition-colors"
            >
              <IconPlus size={13} /> Add
            </button>
          </div>
        </>
      )}
      {error && <p role="alert" className="text-xs text-red-500 mt-1">{error}</p>}
      {message && <p role="status" className="text-xs text-green-600 dark:text-green-400 mt-1">{message}</p>}
      {servers && (
        <p className="text-xs text-zinc-400 mt-2">
          <button onClick={() => void publish()} disabled={busy || !ndk} className="text-accent hover:underline disabled:opacity-40">
            {busy ? 'Publishing...' : 'Publish this list'}
          </button>{' '}
          so that other apps find your pictures and use the same servers.
        </p>
      )}
    </section>
  );
}
