import { getSitesOn } from './store/settings';

const IDS = ['nostru-bridge', 'nostru-provider'];

async function apply(): Promise<void> {
  const [on, present] = await Promise.all([getSitesOn(), chrome.scripting.getRegisteredContentScripts({ ids: IDS })]);
  if (present.length === (on ? IDS.length : 0)) return;
  if (present.length > 0) await chrome.scripting.unregisterContentScripts({ ids: present.map(s => s.id) });
  if (!on) return;
  const common = { matches: ['https://*/*', 'http://*/*'], runAt: 'document_start' as const, persistAcrossSessions: true };
  await chrome.scripting.registerContentScripts([
    { ...common, id: 'nostru-bridge', js: ['content-scripts/content.js'] },
    { ...common, id: 'nostru-provider', js: ['content-scripts/nostr-provider.js'], world: 'MAIN' },
  ]);
}

let last: Promise<void> = Promise.resolve();

// Web pages get code from Nostru only while the user wants to sign in to sites with it. Off, no page holds any,
// so a site cannot even see that Nostru is installed. One change at a time, since two at once would clash.
export function applySites(): Promise<void> {
  const work = last.then(apply);
  last = work.catch(() => {});
  return work;
}
