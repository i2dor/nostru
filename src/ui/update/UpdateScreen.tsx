import { useEffect, useRef, useState } from 'react';
import { IconCheck, IconFolder, IconRefresh } from '@tabler/icons-react';
import { askAccess, GITHUB, hasAccess, onAccess } from '../../core/access';
import { DEFAULT_RELAYS } from '../../core/ndk/config';
import { versionLabel } from '../../core/build';
import { isOnAir } from '../../core/store/onAir';
import { followLooks } from '../../core/store/theme';
import { chooseFolder, forgetFolder, isOurFolder, keepFolder, keptFolder, mayWrite, writeFiles, type Folder } from '../../core/update/folder';
import { getVersion, hashOf, moreIn, readOwn, restartInto, WrongArchiveError } from '../../core/update/install';
import { fromStore, isNewer, knownRelease, lookForRelease, MAX_ARCHIVE, pageOf, type Release } from '../../core/update/release';

const MAIN = 'inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent/90 disabled:opacity-50';
const small = 'text-xs leading-relaxed text-zinc-500 dark:text-zinc-400';

const openExtensions = () => void chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });

function ByHand({ version, hash }: { version: string; hash: string }) {
  const [checked, setChecked] = useState<{ name: string; right: boolean; more: string[] } | null>(null);
  const last = useRef<File>(); // the answer for an earlier one comes too late
  const check = async (file: File | undefined) => {
    last.current = file;
    setChecked(null);
    if (!file) return;
    const bytes = file.size <= MAX_ARCHIVE ? await file.arrayBuffer().then(all => new Uint8Array(all), () => null) : null;
    const right = !!bytes && await hashOf(bytes) === hash;
    const more = right ? await moreIn(bytes, version).catch(() => ['something that Nostru could not read']) : [];
    if (last.current === file) setChecked({ name: file.name, right, more });
  };
  return (
    <details className={small}>
      <summary className="cursor-pointer">Do it by hand</summary>
      <p className="mt-2 break-all">SHA-256: {hash}</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        <li>Download <strong>nostru-{version}-chrome.zip</strong> from <a href={pageOf(version)} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">its page on GitHub</a>.</li>
        <li>
          Check it: <label className="cursor-pointer text-accent hover:underline">choose the zip file<input type="file" accept=".zip" className="sr-only" onChange={e => { const [file] = e.target.files ?? []; e.target.value = ''; void check(file); }} /></label>, and Nostru compares it with the one that its maker signed.
          {checked?.right === true && <span role="status" className="block break-all font-medium text-green-600 dark:text-green-400">{checked.name} is the right one.</span>}
          {checked && checked.more.length > 0 && <span role="alert" className="block break-words">It asks for something that this one does not have: <strong>{checked.more.join(', ')}</strong></span>}
          {checked?.right === false && <span role="alert" className="block break-words font-medium text-red-500">{checked.name} is not the file that the maker of Nostru signed. Delete it, and do not install it.</span>}
        </li>
        <li>Unzip that same file and put the new files in the folder of Nostru, over the old ones.</li>
        <li>Open <button type="button" onClick={openExtensions} className="text-accent hover:underline">chrome://extensions</button> and press the reload arrow on the Nostru card. Never press <strong>Remove</strong>: it deletes your accounts.</li>
      </ol>
    </details>
  );
}

export function UpdateScreen() {
  const now = chrome.runtime.getManifest().version;
  const after = location.hash === '#done' ? 'done' : location.hash === '#again' ? 'again' : null;
  const [release, setRelease] = useState<Release | null | undefined>(undefined); // undefined: still asking
  const [folder, setFolder] = useState<Folder | null>(null);
  const [github, setGithub] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [wrong, setWrong] = useState(false); // what lies on GitHub is not what was signed
  const [wait, setWait] = useState<{ files: Map<string, Uint8Array<ArrayBuffer>>; more: string[]; folder: Folder } | null>(null);

  useEffect(() => followLooks(), []);
  useEffect(() => {
    const look = () => void hasAccess(GITHUB).then(setGithub);
    look();
    return onAccess(look);
  }, []);
  useEffect(() => {
    void keptFolder().then(setFolder);
    void (async () => {
      const known = await knownRelease();
      if (known) setRelease(known);
      await lookForRelease([...DEFAULT_RELAYS], 0);
      setRelease(await knownRelease());
    })().catch(() => setRelease(null));
  }, []);

  const put = async (into: Folder, files: Map<string, Uint8Array<ArrayBuffer>>, version: string) => {
    await writeFiles(into, files, done => setBusy(`Writing file ${done} of ${files.size}. Leave this page open.`));
    setBusy('Starting the new version...');
    await restartInto(version);
  };

  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setError('');
    setBusy('One moment...');
    try { await work(); } catch (err) { setWrong(err instanceof WrongArchiveError); setError(err instanceof Error ? err.message : 'Something went wrong. Try again.'); }
    setBusy('');
  };

  const update = (another = false) => run(async () => {
    if (!release) return;
    if (await isOnAir()) throw new Error('You are live. End the live first, because Nostru closes during an update.');
    // Chrome's own windows open only right after a click, so they come before the download
    let into = another ? null : folder;
    if (into && !await mayWrite(into)) throw new Error('Chrome needs your permission to write into the folder. Press Update again and allow it.');
    if (!into) {
      into = await chooseFolder();
      if (!into) return;
      if (!await isOurFolder(into, readOwn)) {
        await forgetFolder().catch(() => { /* there was none */ });
        setFolder(null);
        throw new Error(`Chrome does not load Nostru from the folder "${into.name}". Choose the one that stands next to "Loaded from" in the details of Nostru.`);
      }
      await keepFolder(into).catch(() => { /* then it is chosen again the next time */ });
      setFolder(into);
    } else if (!await isOurFolder(into, readOwn).catch(() => false)) {
      await forgetFolder();
      setFolder(null);
      throw new Error('The folder of Nostru was moved. Press the button again and choose it.');
    }
    setBusy('Getting the new version from GitHub...');
    const { files, more } = await getVersion(release, share => setBusy(`Getting the new version from GitHub: ${Math.round(share * 100)}%`));
    if (more.length > 0) { setWait({ files, more, folder: into }); return; }
    await put(into, files, release.version);
  });

  const ahead = !!release && isNewer(release.version, now);
  return (
    <main className="min-h-screen bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <div className="mx-auto max-w-lg space-y-5 px-6 py-12">
        <div className="flex items-center gap-3">
          <img src="/icon/48.png" width={40} height={40} alt="" />
          <h1 className="text-xl font-semibold">{after === 'done' ? 'Nostru is up to date' : 'Update Nostru'}</h1>
        </div>
        {fromStore() ? <p className="text-sm">Chrome updates this Nostru by itself.</p> : after === 'done' ? (
          <>
            <p className="flex items-center gap-2 text-sm"><IconCheck size={18} className="text-green-600 dark:text-green-400" /> You have {versionLabel()} now. Your accounts are where they were.</p>
            <p className={small}>Unlock Nostru with your password, and reload web pages where you use it to sign in. <a href={pageOf(now)} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">What is new in {now}</a></p>
          </>
        ) : (
          <>
            {after === 'again' && <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm">The new files are in place, but Chrome still runs {now}. Open <button type="button" onClick={openExtensions} className="text-accent hover:underline">chrome://extensions</button> and press the reload arrow on the Nostru card.</p>}
            {release === undefined && <p className="text-sm text-zinc-500">Looking for a new version...</p>}
            {release !== undefined && !ahead && <p className="text-sm">You have {versionLabel()}. {release ? 'There is nothing newer.' : 'No relay knows of a newer one.'}</p>}
            {release && ahead && (
              <>
                <p className="text-sm">You have {now}. <strong>{release.version}</strong> is out.{release.news && ` ${release.news}`} <a href={pageOf(release.version)} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">All that is new</a></p>
                <p className={small}>Nostru closes for a moment and you unlock it again with your password. Send or save what you are writing first.</p>
                {github && !folder && !wait && (
                  <div className="space-y-2 rounded-xl border border-zinc-200 p-4 text-sm dark:border-zinc-800">
                    <p>The first time, show Nostru its own folder: the one that you chose with <strong>Load unpacked</strong>.</p>
                    <p className={small}>Not sure where it is? <button type="button" onClick={openExtensions} className="text-accent hover:underline">Open the details of Nostru</button> and look next to <strong>Loaded from</strong>. When Chrome asks, press <strong>Allow</strong>.</p>
                  </div>
                )}
                {!github ? (
                  <div className="space-y-3 rounded-xl border border-zinc-200 p-4 text-sm dark:border-zinc-800">
                    <p>The new version comes from GitHub, and Nostru has no access to any website by itself. Chrome asks you once.</p>
                    <button type="button" onClick={() => void askAccess(GITHUB).then(setGithub)} className={MAIN}>Allow GitHub</button>
                  </div>
                ) : wait ? (
                  <div role="alert" className="space-y-3 rounded-xl border border-amber-500/50 p-4 text-sm">
                    <p>The new version asks for something that this one does not have: <strong>{wait.more.join(', ')}</strong></p>
                    <button type="button" disabled={!!busy} onClick={() => void run(() => put(wait.folder, wait.files, release.version))} className={MAIN}>Install it</button>
                  </div>
                ) : (
                  <button type="button" disabled={!!busy} onClick={() => void update()} className={MAIN}>
                    {folder ? <><IconRefresh size={16} /> Update to {release.version}</> : <><IconFolder size={16} /> Choose the folder and update</>}
                  </button>
                )}
                {folder && !wait && !busy && <p className={small}>Folder: {folder.name}. <button type="button" onClick={() => void update(true)} className="text-accent hover:underline">Choose another</button></p>}
                {busy && <p role="status" className="text-sm text-zinc-500">{busy}</p>}
                {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
                <p className={small}>The archive comes from GitHub. Nostru installs it only if it is exactly the one that the maker of Nostru signed.</p>
                {!wrong && <ByHand version={release.version} hash={release.hash} />}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
