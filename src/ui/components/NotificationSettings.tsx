import { useCallback, useState } from 'react';
import { getNotifyNumber, getNotifyPopups, setNotifyNumber, setNotifyPopups } from '../../core/store/settings';
import { useStoredFlag } from '../feed/hooks';

function Switch({ on, label, children, onChange }: { on: boolean; label: string; children: string; onChange: (on: boolean) => void }) {
  return (
    <button onClick={() => onChange(!on)} role="switch" aria-checked={on} className="flex items-center justify-between w-full py-2 text-left">
      <div>
        <span className="text-sm">{label}</span>
        <p className="text-xs text-zinc-400 mt-0.5">{children}</p>
      </div>
      <span className={`w-8 h-4 rounded-full transition-colors relative shrink-0 ml-4 ${on ? 'bg-accent' : 'bg-zinc-300 dark:bg-zinc-600'}`}>
        <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </span>
    </button>
  );
}

export function NotificationSettings() {
  const number = useStoredFlag('settings', getNotifyNumber);
  const popups = useStoredFlag('settings', getNotifyPopups);
  const [tried, setTried] = useState(false);

  const tryOne = useCallback(() => {
    chrome.notifications.create(`try-${Date.now()}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icon/48.png'),
      title: 'Nostru',
      message: 'Pop-ups work.',
    });
    setTried(true);
  }, []);

  return (
    <section className="px-4 py-4 border-b border-zinc-100 dark:border-zinc-800">
      <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-3">Notifications</h2>
      <Switch on={number} label="Number on the Nostru icon" onChange={on => void setNotifyNumber(on)}>
        How many answers, mentions, reactions, zaps and private messages are new. It goes away when you open them. Nostru looks every 5 minutes. A sign says what kind they are: an envelope, a zap, an @, a heart, a repost, or a bell for several. Comments on the web page you are on have a green number, or a green dot next to other news
      </Switch>
      <Switch on={popups} label="Pop-ups on the screen" onChange={on => void setNotifyPopups(on)}>
        The same news in a corner of the screen. More than three at once come as one
      </Switch>
      {popups && <button onClick={tryOne} className="text-xs text-accent hover:underline">Show one now</button>}
      {popups && tried && (
        <p className="text-xs text-zinc-400 mt-1">
          Nothing came? Your computer holds them back. On a Mac, open System Settings, Notifications, Google Chrome, turn on
          Allow notifications, and check that no Focus is on.
        </p>
      )}
    </section>
  );
}
