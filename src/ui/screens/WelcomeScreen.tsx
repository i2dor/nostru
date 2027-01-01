import { useEffect, useState, type ReactNode } from 'react';
import {
  IconArrowUpRight, IconBook, IconCheck, IconHeart, IconMessageCircle, IconMessages, IconPin, IconPinFilled, IconPuzzle,
} from '@tabler/icons-react';
import { followLooks } from '../../core/store/theme';
import { LevelChoice } from '../components/LevelChoice';
import { HelpScreen } from './HelpScreen';

const README = 'https://github.com/i2dor/nostru#readme';
const logo = { backgroundImage: 'url(/icon/48.png)' };
const frame = 'relative h-40 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 select-none';

function Logo({ className }: { className: string }) {
  return <span className={`block shrink-0 bg-contain bg-center bg-no-repeat ${className}`} style={logo} />;
}

function Lines({ widths }: { widths: string[] }) {
  return <>{widths.map((w, i) => <span key={i} className={`block h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-700 ${w}`} />)}</>;
}

function BrowserBar({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 py-2">
      <span className="h-4 flex-1 rounded-full bg-zinc-100 dark:bg-zinc-700" />
      {children}
    </div>
  );
}

function PinPicture() {
  return (
    <div className={frame} aria-hidden>
      <BrowserBar>
        <span className="rounded-md p-0.5 text-accent ring-2 ring-accent dark:text-accent-light"><IconPuzzle size={16} /></span>
      </BrowserBar>
      <div className="absolute right-2.5 top-11 w-40 space-y-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 p-2.5 shadow-lg">
        <span className="block text-[10px] font-medium text-zinc-500">Extensions</span>
        <span className="flex items-center gap-2 text-xs">
          <Logo className="h-4 w-4" />
          <span className="flex-1 font-medium">Nostru</span>
          <span className="rounded-md p-0.5 text-accent ring-2 ring-accent dark:text-accent-light"><IconPin size={14} /></span>
        </span>
        <span className="flex items-center gap-2 opacity-40">
          <span className="h-4 w-4 rounded-sm bg-zinc-300 dark:bg-zinc-600" />
          <span className="h-1.5 flex-1 rounded-full bg-zinc-300 dark:bg-zinc-600" />
          <IconPin size={14} />
        </span>
      </div>
    </div>
  );
}

function PanelPicture() {
  return (
    <div className={frame} aria-hidden>
      <BrowserBar>
        <span className="rounded-md p-0.5 ring-2 ring-accent"><Logo className="h-4 w-4" /></span>
      </BrowserBar>
      <div className="flex h-full">
        <div className="flex-1 space-y-2 p-3"><Lines widths={['w-3/4', 'w-full', 'w-5/6', 'w-2/3']} /></div>
        <div className="h-full w-28 space-y-2.5 border-l-2 border-accent bg-white dark:bg-zinc-800 p-2.5">
          <span className="block text-[10px] font-medium text-accent dark:text-accent-light">Nostru</span>
          {[0, 1].map(i => (
            <span key={i} className="flex gap-1.5">
              <span className="h-4 w-4 shrink-0 rounded-full bg-accent/30" />
              <span className="flex-1 space-y-1">
                <Lines widths={['w-full', 'w-2/3']} />
                <span className="flex gap-2 text-zinc-400"><IconMessageCircle size={8} /><IconHeart size={8} /></span>
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function AccountPicture() {
  return (
    <div className={`${frame} flex flex-col justify-center gap-2.5 px-5`} aria-hidden>
      <span className="flex rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 p-0.5 text-center text-[11px]">
        <span className="flex-1 rounded-md bg-accent py-1 font-medium text-white">New account</span>
        <span className="flex-1 py-1 text-zinc-500">Import key</span>
      </span>
      <span className="space-y-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 p-2.5">
        <span className="block text-[9px] uppercase tracking-wide text-zinc-400">Secret key (nsec) - keep private</span>
        <span className="block font-mono text-[11px] text-red-500">nsec1••••••••••••••</span>
      </span>
      <span className="rounded-lg bg-accent py-1.5 text-center text-[11px] font-medium text-white">I saved my key - continue</span>
    </div>
  );
}

function Step({ number, title, done, picture, children }: { number: number; title: string; done?: boolean; picture: ReactNode; children: ReactNode }) {
  return (
    <li className="space-y-3">
      {picture}
      <div className="flex gap-3">
        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-medium text-white ${done ? 'bg-green-600' : 'bg-accent'}`}>
          {done ? <IconCheck size={14} aria-label="Done" /> : number}
        </span>
        <div className="space-y-2">
          <h2 className="text-sm font-medium leading-6">{title}</h2>
          <div className="space-y-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{children}</div>
        </div>
      </div>
    </li>
  );
}

export function WelcomeScreen() {
  const [pinned, setPinned] = useState(false);
  const [windowId, setWindowId] = useState<number | null>(null);
  const [opened, setOpened] = useState(false);

  useEffect(() => followLooks(), []);
  useEffect(() => {
    void chrome.windows.getCurrent().then(w => setWindowId(w.id ?? null));
    const check = () => { void chrome.action.getUserSettings().then(s => setPinned(s.isOnToolbar)); };
    check();
    const timer = setInterval(check, 1000);
    return () => clearInterval(timer);
  }, []);

  const open = () => {
    if (windowId === null) return;
    chrome.sidePanel.open({ windowId }).then(() => setOpened(true)).catch(() => { /* the icon opens it too */ });
  };

  return (
    <div className="min-h-screen bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      <main className="mx-auto max-w-4xl space-y-12 px-6 py-12">
        <header className="space-y-3 text-center">
          <Logo className="mx-auto h-12 w-12" />
          <h1 className="text-2xl font-medium">Nostru is installed. Three steps to start.</h1>
          <p className="mx-auto max-w-xl text-sm leading-relaxed text-zinc-500">
            Nostru is a social network where your account belongs to you. It opens in a panel beside the page you are reading.
          </p>
        </header>

        <ol className="grid gap-8 md:grid-cols-3">
          <Step number={1} title="Pin the icon" done={pinned} picture={<PinPicture />}>
            <p>
              At the top right of Chrome, click the puzzle piece <IconPuzzle size={15} className="inline align-text-bottom" />, then the
              pin <IconPin size={15} className="inline align-text-bottom" /> next to <strong>Nostru</strong>.
            </p>
            {pinned && <p className="flex items-center gap-1 text-green-600 dark:text-green-400"><IconPinFilled size={14} /> Pinned.</p>}
          </Step>
          <Step number={2} title="Open Nostru" done={opened} picture={<PanelPicture />}>
            <p>Click the Nostru icon. The panel opens on the side.</p>
            <button
              type="button"
              onClick={open}
              disabled={windowId === null}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent/90 disabled:opacity-50"
            >
              Open it now
            </button>
          </Step>
          <Step number={3} title="Make your account" picture={<AccountPicture />}>
            <p>
              Press <strong>Get started</strong>, then <strong>New account</strong>. If you already use Nostr, choose <strong>Import key</strong>.
            </p>
            <p>
              Save your secret key (<strong>nsec</strong>) outside the browser. If you lose it, nobody can bring the account back.
            </p>
          </Step>
        </ol>

        <section className="flex gap-4 rounded-xl border border-accent/40 bg-accent/5 px-5 py-4">
          <IconMessages size={22} className="mt-0.5 shrink-0 text-accent dark:text-accent-light" />
          <div className="space-y-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            <h2 className="text-base font-medium text-zinc-900 dark:text-zinc-100">Then comment on any web page</h2>
            <p>
              Open an article, a video or a shop, and Nostru beside it. At the top of the panel, press <strong>Turn it on</strong> under{' '}
              <strong>Comment on any web page</strong>. Chrome asks you for access to websites. From then on the line{' '}
              <strong>Comment on the open web page</strong> stands there, on every page.
            </p>
          </div>
        </section>

        <section className="space-y-3">
          <div>
            <h2 className="text-base font-medium">How much do you want to see?</h2>
            <p className="mt-1 text-sm leading-relaxed text-zinc-500">
              Nostru starts simple, and offers you more once you know your way around. Change it at any time in <strong>Settings</strong>, <strong>How much you see</strong>.
            </p>
          </div>
          <LevelChoice wide />
        </section>

        <section id="guide" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-medium"><IconBook size={18} className="text-accent dark:text-accent-light" /> Guide</h2>
            <a href={README} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-sm text-accent hover:underline dark:text-accent-light">
              Read more on GitHub <IconArrowUpRight size={14} />
            </a>
          </div>
          <div className="h-[32rem] overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
            <HelpScreen />
          </div>
        </section>
      </main>
    </div>
  );
}
