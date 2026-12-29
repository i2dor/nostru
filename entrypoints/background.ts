import { executeNip07 } from '../src/core/nip07/execute';
import { ApprovalQueue } from '../src/core/nip07/approvalQueue';
import { actionFor, previewFor, siteOrigin } from '../src/core/nip07/policy';
import { getDecision, rememberDecision, removeOldPermissions } from '../src/core/store/permissions';
import type { ApprovalResult, PendingApproval, BridgeNip07Request } from '../src/core/nip07/types';
import { resolveScanKeys, type PaymentMode } from '../src/core/sp/scanKeys';
import { DEFAULT_INDEX_SERVER } from '../src/core/sp/helper';
import { DEFAULT_RELAYS } from '../src/core/ndk/config';
import { getSavedRelays } from '../src/core/store/relays';
import { sessionKeyForActive, requireConsistentSession } from '../src/core/keys/session';
import { hexToBytes } from '../src/core/keys/crypto';
import { executeRemote, type RemoteSession } from '../src/core/remote/signer';
import type { RemoteInfo } from '../src/core/store/accounts';
import { getOpenIn, getPageComments, getSitesOn } from '../src/core/store/settings';
import { applySites } from '../src/core/sites';
import { lockIfIdle, watchIdle } from '../src/core/autoLock';
import { openInTab, openWelcome } from '../src/core/openPages';
import { applyClipMenu, clipClicked } from '../src/core/clip/menu';
import { recount, refreshPages } from '../src/core/pages/refresh';
import { showBadge, showBadges } from '../src/core/pages/badge';
import { markTab, markTabs } from '../src/core/pages/marks';
import { forgetPages } from '../src/core/pages/cache';
import { runMigrationIfNeeded } from '../src/core/store/migration';
import { countNewMessages } from '../src/core/dm/notify';

interface SpRequest {
  type: 'sp:identify' | 'sp:scan' | 'sp:scan_tx' | 'sp:scan_esplora' | 'sp:sweep';
  server?: string;
  birthdayHeight?: number;
  tipHeight?: number;
  includeMoved?: boolean;
  txid?: string;
  explorer?: string;
  utxos?: unknown[];
  destination?: string;
  feeRate?: number;
  paymentMode?: PaymentMode;
  paymentIndex?: number;
}

type IncomingMessage = BridgeNip07Request | ApprovalResult | SpRequest;

// --- notification system ---

const ALARM_NAME = 'notif-poll';
const POLL_INTERVAL_MINUTES = 5;
const ACCOUNTS_KEY = 'nostru:accounts';
const ICON_URL = chrome.runtime.getURL('icon/48.png');

interface NostrEvent {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  content: string;
  tags: string[][];
}

interface AccountsStore {
  accounts: { pubkey: string }[];
  activeId: string | null;
}

async function getActivePubkey(): Promise<string | null> {
  const local = await chrome.storage.local.get(ACCOUNTS_KEY);
  const store = local[ACCOUNTS_KEY] as AccountsStore | undefined;
  return store?.activeId ?? store?.accounts[0]?.pubkey ?? null;
}

async function getActivePrivHex(): Promise<string | null> {
  const [sessionData, activePubkey] = await Promise.all([
    chrome.storage.session.get('nostru:session'),
    getActivePubkey(),
  ]);
  const s = sessionData['nostru:session'] as { pubkey: string; hex?: string } | undefined;
  return sessionKeyForActive(s, activePubkey ?? undefined);
}

// The connection to the signer app, when the active account keeps its key there
async function getActiveRemote(): Promise<RemoteSession | null> {
  const [data, pubkey] = await Promise.all([chrome.storage.session.get('nostru:session'), getActivePubkey()]);
  const s = data['nostru:session'] as { pubkey: string; clientHex?: string; remote?: RemoteInfo } | undefined;
  if (!s?.clientHex || !s.remote || s.pubkey !== pubkey) return null;
  return { pubkey, clientKey: hexToBytes(s.clientHex), info: s.remote };
}

async function getReadRelays(pubkey: string): Promise<string[]> {
  const urls = (await getSavedRelays(pubkey)).filter(r => r.read).map(r => r.url);
  return urls.length ? urls : [...DEFAULT_RELAYS];
}

async function getBlockedPubkeys(activePubkey: string): Promise<Set<string>> {
  const k = `blocks:${activePubkey}`;
  const result = await chrome.storage.local.get(k);
  return new Set((result[k] as string[] | undefined) ?? []);
}

async function getLastSeen(activePubkey: string): Promise<number> {
  const k = `notif_last_seen:${activePubkey}`;
  const result = await chrome.storage.local.get(k);
  return (result[k] as number | undefined) ?? 0;
}

async function setLastSeen(activePubkey: string, ts: number): Promise<void> {
  await chrome.storage.local.set({ [`notif_last_seen:${activePubkey}`]: ts });
}

function notifTitle(kind: number): string {
  if (kind === 4) return 'New message';
  if (kind === 7) return 'New reaction';
  if (kind === 6 || kind === 16) return 'New repost';
  if (kind === 1111) return 'New comment';
  if (kind === 9735) return 'New zap';
  return 'New mention';
}

function notifBody(event: NostrEvent): string {
  if (event.kind === 4) return 'You have a new private message';
  const raw = event.content.trim();
  if (event.kind === 9735) return 'Someone zapped you';
  if (event.kind === 6 || event.kind === 16) return `From ${event.pubkey.slice(0, 8)}...`;
  if (event.kind === 7) return `${raw || '+'} from ${event.pubkey.slice(0, 8)}...`;
  return raw.slice(0, 120) || 'View note';
}

function fetchEventsFromRelay(
  url: string,
  pubkey: string,
  since: number,
  out: NostrEvent[],
): Promise<void> {
  return new Promise(resolve => {
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      resolve();
      return;
    }

    const subId = 'n1';
    const timer = setTimeout(() => {
      try { ws.close(); } catch { /* ignore */ }
      resolve();
    }, 8000);

    ws.onopen = () => {
      ws.send(JSON.stringify(['REQ', subId, {
        kinds: [1, 4, 6, 7, 16, 1111, 9735],
        '#p': [pubkey],
        since,
        limit: 20,
      }]));
    };

    ws.onmessage = e => {
      try {
        const msg = JSON.parse(e.data as string) as unknown[];
        if (msg[0] === 'EVENT' && msg[1] === subId) {
          out.push(msg[2] as NostrEvent);
        } else if (msg[0] === 'EOSE') {
          clearTimeout(timer);
          try { ws.close(); } catch { /* ignore */ }
          resolve();
        }
      } catch { /* ignore malformed */ }
    };

    ws.onerror = () => { clearTimeout(timer); resolve(); };
    ws.onclose = () => { clearTimeout(timer); resolve(); };
  });
}

async function checkNotifications(): Promise<void> {
  const pubkey = await getActivePubkey();
  if (!pubkey) return;

  // Keepalive: prevent MV3 service worker from terminating during async WebSocket ops
  const keepalive = setInterval(() => {
    chrome.storage.session.set({ _ka: Date.now() }).catch(() => { /* ignore */ });
  }, 4000);

  try {
    // Run migration before reading per-account keys so they exist for this session.
    await runMigrationIfNeeded(pubkey);

    let since = await getLastSeen(pubkey);
    if (since === 0) {
      // First run: only surface the past hour to avoid a notification flood
      since = Math.floor(Date.now() / 1000) - 3600;
      await setLastSeen(pubkey, since);
      // Don't return - still fetch from `since` so first-run notifications work
    }

    const [relays, blocked] = await Promise.all([getReadRelays(pubkey), getBlockedPubkeys(pubkey)]);
    const collected: NostrEvent[] = [];

    const [newMessages] = await Promise.all([
      countNewMessages(pubkey, await getActivePrivHex(), relays, blocked),
      ...relays.slice(0, 3).map(url => fetchEventsFromRelay(url, pubkey, since + 1, collected)),
    ]);

    if (newMessages > 0) {
      chrome.notifications.create(`dm-${Date.now()}`, {
        type: 'basic',
        iconUrl: ICON_URL,
        title: newMessages === 1 ? 'New message' : 'New messages',
        message: newMessages === 1 ? 'You have a new private message' : `You have ${newMessages} new private messages`,
      });
    }

    // Deduplicate by id; skip own events and blocked pubkeys
    const seen = new Set<string>();
    const fresh = collected.filter(ev => {
      if (seen.has(ev.id)) return false;
      seen.add(ev.id);
      return ev.pubkey !== pubkey && !blocked.has(ev.pubkey);
    });

    fresh.sort((a, b) => a.created_at - b.created_at);

    for (const ev of fresh) {
      chrome.notifications.create(ev.id, {
        type: 'basic',
        iconUrl: ICON_URL,
        title: notifTitle(ev.kind),
        message: notifBody(ev),
      });
    }

    if (fresh.length > 0) {
      const maxTs = Math.max(...fresh.map(ev => ev.created_at));
      await setLastSeen(pubkey, maxTs);
    }
  } finally {
    clearInterval(keepalive);
  }
}

// What a click on the icon opens. With the side panel, Chrome opens it and onClicked does not fire.
async function applyOpenIn(): Promise<void> {
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: (await getOpenIn()) === 'panel' });
}

// --- comments on web pages ---

async function lookForPageComments(freshMs?: number): Promise<void> {
  const active = await getActivePubkey();
  const pubkey = await getPageComments() ? active : null;
  if (active && !pubkey) await forgetPages(active);
  await showBadges(pubkey); // what is known already, or nothing when it is turned off
  if (!pubkey) return;
  await refreshPages(pubkey, await getReadRelays(pubkey), freshMs);
  await showBadges(pubkey);
}

async function badgeFor(tabId: number): Promise<void> {
  const [tab, pubkey] = [await chrome.tabs.get(tabId), await getPageComments() ? await getActivePubkey() : null];
  await showBadge(tab, pubkey);
  await markTab(tab, pubkey);
}

// --- automatic lock ---

const LOCK_ALARM = 'lock-later';
let scansRunning = 0;
let lastScanEnd = 0;

async function lockWhenIdle(): Promise<void> {
  // A long scan runs in parts. The minute after each part belongs to it too.
  const busy = scansRunning > 0 || Date.now() - lastScanEnd < 60_000;
  if (await lockIfIdle(busy) === 'later') await chrome.alarms.create(LOCK_ALARM, { delayInMinutes: 1 });
}

// --- background entrypoint ---

export default defineBackground(() => {
  applyOpenIn().catch(() => { /* Chrome keeps the last choice */ });
  applyClipMenu().catch(() => { /* Chrome keeps the last menu */ });
  // Code that runs in web pages cannot read what Nostru saves
  chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => { /* tried again at the next start */ });
  applySites().catch(() => { /* tried again at the next start */ });
  watchIdle().catch(() => { /* Chrome keeps the last interval */ });
  chrome.idle.onStateChanged.addListener(state => {
    if (state !== 'active') lockWhenIdle().catch(() => { /* tried again when the state changes */ });
  });
  lookForPageComments().catch(() => { /* tried again at the next alarm */ });
  chrome.tabs.onActivated.addListener(({ tabId }) => { badgeFor(tabId).catch(() => { /* the tab was closed */ }); });
  chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (change.url || change.status === 'complete') badgeFor(tabId).catch(() => { /* the tab was closed */ });
  });
  chrome.storage.session.onChanged.addListener(changes => {
    if (!Object.keys(changes).some(key => key.startsWith('nostru:pageCounts:'))) return;
    getPageComments().then(on => (on ? getActivePubkey() : null)).then(async pubkey => { await showBadges(pubkey); await markTabs(pubkey); }).catch(() => { /* shown at the next page */ });
  });
  chrome.storage.local.onChanged.addListener(changes => {
    if (Object.keys(changes).some(key => /^(?:wot|blocks|mutes):/.test(key))) {
      getPageComments().then(on => (on ? getActivePubkey() : null)).then(pubkey => (pubkey ? recount(pubkey) : undefined)).catch(() => { /* counted again at the next look */ });
    }
    const { oldValue: before, newValue: after } = changes[ACCOUNTS_KEY] ?? {};
    for (const { pubkey } of (before as AccountsStore | undefined)?.accounts ?? []) {
      if ((after as AccountsStore | undefined)?.accounts.some(a => a.pubkey === pubkey)) continue;
      forgetPages(pubkey).catch(() => { /* it is gone when the browser closes */ });
    }
    // Someone who changes the account wants to see what is there for this one, not in ten minutes
    if ('settings' in changes || ACCOUNTS_KEY in changes) lookForPageComments(60_000).catch(() => { /* tried again at the next alarm */ });
    if (!('settings' in changes)) return;
    applyOpenIn().catch(() => { /* Chrome keeps the last choice */ });
    applyClipMenu().catch(() => { /* Chrome keeps the last menu */ });
    applySites().catch(() => { /* tried again at the next start */ });
    watchIdle().catch(() => { /* Chrome keeps the last interval */ });
  });
  chrome.action.onClicked.addListener(() => { void openInTab(); });
  chrome.contextMenus.onClicked.addListener(clipClicked);

  // NIP-07 message handler
  chrome.runtime.onMessage.addListener(
    (msg: IncomingMessage, sender, sendResponse) => {
      if (msg.type === 'nip07-request') {
        handleNip07(msg as BridgeNip07Request, sender)
          .then(result => sendResponse({ result }))
          .catch((err: unknown) =>
            sendResponse({ error: err instanceof Error ? err.message : 'Unknown error' }),
          );
        return true;
      }

      if (!isOwnPage(sender)) return;

      if (msg.type === 'nip07-approval-result') {
        const { requestId, approved, remember } = msg as ApprovalResult;
        approvals.answer(requestId, approved === true, remember === true)
          .then(() => sendResponse({ result: true }))
          .catch(() => sendResponse({ error: 'Could not save the answer' }));
        return true;
      }

      if (msg.type === 'sp:identify' || msg.type === 'sp:scan' || msg.type === 'sp:scan_tx' || msg.type === 'sp:scan_esplora' || msg.type === 'sp:sweep') {
        scansRunning++;
        handleSpRequest(msg as SpRequest)
          .then(result => sendResponse({ result }))
          .catch((err: unknown) =>
            sendResponse({ error: err instanceof Error ? err.message : String(err) }),
          )
          .finally(() => {
            scansRunning--;
            if (msg.type !== 'sp:identify') lastScanEnd = Date.now();
          });
        return true;
      }
    },
  );

  chrome.windows.onRemoved.addListener(windowId => {
    const requestId = approvalWindows.get(windowId);
    if (requestId === undefined) return;
    approvalWindows.delete(windowId);
    approvals.windowClosed(requestId);
  });

  removeOldPermissions().catch(() => { /* retried at the next start */ });

  // Notification alarm: create if not already scheduled
  chrome.alarms.get(ALARM_NAME, existing => {
    if (!existing) {
      chrome.alarms.create(ALARM_NAME, {
        delayInMinutes: 1,
        periodInMinutes: POLL_INTERVAL_MINUTES,
      });
    }
  });

  chrome.alarms.onAlarm.addListener(alarm => {
    if (alarm.name === ALARM_NAME) {
      checkNotifications().catch(() => { /* silent failure */ });
      lookForPageComments().catch(() => { /* tried again at the next alarm */ });
    }
    if (alarm.name === LOCK_ALARM) lockWhenIdle().catch(() => { /* tried again when the state changes */ });
  });

  // Open sidepanel when a notification is clicked
  chrome.notifications.onClicked.addListener(() => {
    chrome.windows.getLastFocused({ populate: false }, win => {
      if (win?.id) chrome.sidePanel.open({ windowId: win.id }).catch(() => { /* ignore */ });
    });
  });

  // Trigger first check immediately after install/update
  chrome.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === chrome.runtime.OnInstalledReason.INSTALL) void openWelcome();
    chrome.alarms.create(ALARM_NAME, {
      delayInMinutes: 1,
      periodInMinutes: POLL_INTERVAL_MINUTES,
    });
    checkNotifications().catch(() => { /* silent failure */ });
  });
});

function callNativeHost(message: Record<string, unknown>): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const port = chrome.runtime.connectNative('nostru.sp');

    port.onMessage.addListener((msg: Record<string, unknown>) => {
      if (settled) return;
      settled = true;
      port.disconnect();
      resolve(msg);
    });

    port.onDisconnect.addListener(() => {
      if (settled) return;
      settled = true;
      const err = chrome.runtime.lastError;
      reject(new Error(err?.message ?? 'Native host disconnected unexpectedly'));
    });

    port.postMessage(message);
  });
}

async function handleSpRequest(req: SpRequest): Promise<unknown> {
  if (req.type === 'sp:identify') {
    return callNativeHost({ action: 'identify' });
  }

  const privHex = await getActivePrivHex();
  if (!privHex) throw new Error('Nostru locked - unlock first');

  if (req.type === 'sp:scan') {
    const pubkey = await getActivePubkey();
    if (!pubkey) throw new Error('No active account');
    const keys = await resolveScanKeys(req.paymentMode, privHex, pubkey, req.paymentIndex);
    return callNativeHost({
      action:          'scan',
      scan_priv:       keys.scanPriv,
      spend_pub:       keys.spendPub,
      server:          req.server ?? DEFAULT_INDEX_SERVER,
      birthday_height: req.birthdayHeight ?? 0,
      tip_height:      req.tipHeight ?? 0,
      include_moved:   req.includeMoved === true,
      explorer:        req.explorer,
    });
  }

  if (req.type === 'sp:scan_esplora') {
    const pubkey = await getActivePubkey();
    if (!pubkey) throw new Error('No active account');
    const keys = await resolveScanKeys(req.paymentMode, privHex, pubkey, req.paymentIndex);
    return callNativeHost({
      action:          'scan_esplora',
      scan_priv:       keys.scanPriv,
      spend_pub:       keys.spendPub,
      birthday_height: req.birthdayHeight ?? 0,
      tip_height:      req.tipHeight ?? 0,
      explorer:        req.explorer ?? 'https://mempool.space',
    });
  }

  if (req.type === 'sp:scan_tx') {
    const pubkey = await getActivePubkey();
    if (!pubkey) throw new Error('No active account');
    const keys = await resolveScanKeys(req.paymentMode, privHex, pubkey, req.paymentIndex);
    return callNativeHost({
      action:    'scan_tx',
      scan_priv: keys.scanPriv,
      spend_pub: keys.spendPub,
      txid:      req.txid ?? '',
    });
  }

  if (req.type === 'sp:sweep') {
    const pubkey = await getActivePubkey();
    if (!pubkey) throw new Error('No active account');
    const keys = await resolveScanKeys(req.paymentMode, privHex, pubkey, req.paymentIndex);
    return callNativeHost({
      action:      'sweep',
      spend_priv:  keys.spendPriv,
      utxos:       req.utxos ?? [],
      destination: req.destination ?? '',
      fee_rate:    req.feeRate ?? 10,
    });
  }

  throw new Error('Unknown sp action');
}

const approvalWindows = new Map<number, string>();
let approvalKeepalive: ReturnType<typeof setInterval> | undefined;

const approvals = new ApprovalQueue({
  decide: r => getDecision(r.pubkey, r.origin, r.action),
  remember: (r, decision) => rememberDecision(r.pubkey, r.origin, r.action, decision),
  open: async r => {
    const { id: requestId, ...rest } = r;
    const pending: PendingApproval = { requestId, ...rest };
    await chrome.storage.session.set({ [`nip07-pending-${requestId}`]: pending });
    const url = `${chrome.runtime.getURL('approval.html')}?requestId=${encodeURIComponent(requestId)}`;
    const win = await chrome.windows.create({ url, type: 'popup', width: 420, height: 520, focused: true });
    if (win?.id === undefined) throw new Error('Could not open the approval window');
    approvalWindows.set(win.id, requestId);
    // Chrome may stop an idle service worker after 30 s, and the request would be lost
    clearInterval(approvalKeepalive);
    approvalKeepalive = setInterval(() => {
      chrome.storage.session.set({ _ka: Date.now() }).catch(() => { /* ignore */ });
    }, 20_000);
  },
  close: requestId => {
    clearInterval(approvalKeepalive);
    void chrome.storage.session.remove(`nip07-pending-${requestId}`);
    for (const [windowId, id] of approvalWindows) {
      if (id !== requestId) continue;
      approvalWindows.delete(windowId);
      chrome.windows.remove(windowId).catch(() => { /* already closed */ });
    }
  },
});

// Only Nostru's own pages may answer an approval or use the wallet. A web page's content script may not.
function isOwnPage(sender: chrome.runtime.MessageSender): boolean {
  return sender.id === chrome.runtime.id && (sender.url ?? '').startsWith(chrome.runtime.getURL(''));
}

async function relaysForSite(pubkey: string): Promise<Record<string, { read: boolean; write: boolean }>> {
  return Object.fromEntries((await getSavedRelays(pubkey)).map(({ url, read, write }) => [url, { read, write }]));
}

async function handleNip07(msg: BridgeNip07Request, sender: chrome.runtime.MessageSender): Promise<unknown> {
  const origin = siteOrigin(sender.origin ?? sender.url);
  if (!origin) throw new Error('This page cannot use Nostru');
  // A page that was open when the user turned this off still holds the code
  if (!(await getSitesOn())) throw new Error('Nostru is turned off for websites');
  const action = actionFor(msg.method, msg.params);

  const pubkey = await getActivePubkey();
  if (!pubkey) throw new Error('No active account');
  // The public key and the relays need no private key
  const needsKey = action !== 'identity';
  if (needsKey && !(await getActivePrivHex()) && !(await getActiveRemote())) throw new Error('Wallet locked - unlock Nostru first');

  await approvals.ask({
    id: crypto.randomUUID(),
    origin,
    pubkey,
    method: msg.method,
    action,
    preview: previewFor(msg.method, msg.params),
  });

  // Read again: the approval may have taken minutes
  const pubkeyNow = await getActivePubkey();
  const remote = needsKey ? await getActiveRemote() : null;
  if (remote) {
    if (remote.pubkey !== pubkey) throw new Error('Account changed during approval');
    // Chrome may stop an idle service worker after 30 s, and the user may need longer on the phone
    const keepalive = setInterval(() => {
      chrome.storage.session.set({ _ka: Date.now() }).catch(() => { /* ignore */ });
    }, 20_000);
    try {
      return await executeRemote(msg.method, msg.params, remote);
    } finally {
      clearInterval(keepalive);
    }
  }
  if (needsKey) {
    const privHex = requireConsistentSession(pubkey, await getActivePrivHex(), pubkeyNow);
    return executeNip07(msg.method, msg.params, privHex);
  }
  if (pubkeyNow !== pubkey) throw new Error('Account changed during approval');
  return msg.method === 'getPublicKey' ? pubkey : relaysForSite(pubkey);
}
