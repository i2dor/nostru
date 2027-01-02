import { finalizeEvent, verifyEvent, type NostrEvent } from 'nostr-tools';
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
import { bytesToHex, hexToBytes } from '../src/core/keys/crypto';
import { executeRemote, signRemote, type RemoteSession } from '../src/core/remote/signer';
import { whileSiteWaits } from '../src/core/remote/waiting';
import type { RemoteInfo } from '../src/core/store/accounts';
import { getNotifyNumber, getNotifyPopups, getOpenIn, getPageComments, getSitesOn } from '../src/core/store/settings';
import { applySites } from '../src/core/sites';
import { lockIfIdle, watchIdle } from '../src/core/autoLock';
import { giveBack, onAccess } from '../src/core/access';
import { howItWent } from '../src/core/update/install';
import { openInTab, openUpdate, openWelcome } from '../src/core/openPages';
import { startSimple } from '../src/core/store/level';
import { applyClipMenu, clipClicked } from '../src/core/clip/menu';
import { keepOnPages, recount, refreshPages } from '../src/core/pages/refresh';
import { showBadge, showBadges } from '../src/core/pages/badge';
import { markTab, markTabs } from '../src/core/pages/marks';
import { forgetPages } from '../src/core/pages/cache';
import { runMigrationIfNeeded } from '../src/core/store/migration';
import { countAmong, countNewMessages, messageRelays, messagesSince } from '../src/core/dm/notify';
import type { DecryptedMessage } from '../src/core/dm/types';
import { idsOfMessage } from '../src/core/dm/rooms';
import { getGroupLinks, isAsking } from '../src/core/store/groupLinks';
import { newsOf, NO_NEWS, type News } from '../src/core/notify/news';
import { REMINDER_ALARM, REMINDER_ID, remindersKey, tellReminders } from '../src/core/notify/reminders';
import { isOnAir } from '../src/core/store/onAir';
import { askForNotes } from '../src/core/clip/goNotes';
import { scheduledKey, SCHEDULED_ALARM, sendScheduled, setScheduledAlarm } from '../src/core/store/scheduled';
import { markScheduled } from '../src/core/store/drafts';
import { isUploadsKey } from '../src/core/store/uploads';
import { anyGoing, lookAtUploads, takeNews as takeUploadNews } from '../src/core/media/uploadsAtWork';
import type { UploadNews } from '../src/core/media/uploader';
import { HIGHLIGHT_KIND } from '../src/core/pages/highlights';
import { POST_OUT } from '../src/core/notify/postOut';
import { deliver, listen, listenForWraps } from '../src/core/dm/socket';
import { popupsFor } from '../src/core/notify/popups';
import { newsSince, takeNews } from '../src/core/notify/take';
import { addTold, forgetTold } from '../src/core/notify/told';
import { stayOnLine, together, type Line } from '../src/core/notify/live';
import { newOnPages } from '../src/core/notify/pages';
import { LOOK, oneAtATime } from '../src/core/notify/look';
import { addUnread, getUnread } from '../src/core/store/unread';
import { getReceiptKey, readReceipt } from '../src/core/events/receipt';
import { getMutes } from '../src/core/store/mutes';
import { getDmPeople, isRoomWelcome } from '../src/core/store/dmPeople';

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

type IncomingMessage = BridgeNip07Request | ApprovalResult | SpRequest | UploadNews | { type: typeof LOOK };

// --- notification system ---

const ALARM_NAME = 'notif-poll';
const POLL_INTERVAL_MINUTES = 5;
const ACCOUNTS_KEY = 'nostru:accounts';
const ICON_URL = chrome.runtime.getURL('icon/48.png');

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

const newsFilter = (pubkey: string, since: number) => ({ kinds: [1, 4, 6, 7, 16, 1111, 1222, 1244, 9735], '#p': [pubkey], since });

// What one relay has now. A relay that says nothing is left after eight seconds.
function askRelayForNews(url: string, pubkey: string, since: number): Promise<NostrEvent[]> {
  return new Promise(resolve => {
    const found: NostrEvent[] = [];
    let stop = () => {};
    const finish = () => { clearTimeout(timer); stop(); resolve(found); };
    const timer = setTimeout(finish, 8000);
    stop = listen(url, { ...newsFilter(pubkey, since), limit: 100 }, null, { onEvent: event => { found.push(event); }, onStored: finish, onGone: finish });
  });
}

const MAX_NEWS_RELAYS = 8;

// One after the other: the answers and the web pages are looked at on their own, and both add to the same numbers
let telling: Promise<void> = Promise.resolve();
function tell(pubkey: string, posts: NostrEvent[], messages: number): Promise<void> {
  const told = telling.catch(() => { /* the next one starts anyway */ }).then(async () => {
    await addUnread(pubkey, posts, messages);
    if (!await getNotifyPopups()) return;
    for (const { id, title, message } of popupsFor(posts, messages, pubkey, Date.now())) {
      chrome.notifications.create(id, { type: 'basic', iconUrl: ICON_URL, title, message });
    }
  });
  telling = told;
  return told;
}

// What the user wants to hear about. Strangers wait under Message requests, and with the account locked Nostru cannot
// tell who wrote.
async function whatIsNews(pubkey: string) {
  const [blocked, muted, receiptKey, hex, remote] = await Promise.all([getBlockedPubkeys(pubkey), getMutes(pubkey), getReceiptKey(pubkey), getActivePrivHex(), getActiveRemote()]);
  const secret = hex ?? (remote && bytesToHex(remote.clientKey));
  const people = secret ? await getDmPeople(pubkey, secret) : null;
  const given = secret ? await getGroupLinks(pubkey, secret).catch(() => null) : null;
  const welcome = (ids: string[], writer: string) => !people || isRoomWelcome(people, ids, [writer]);
  // Anyone can write a receipt, so a zap is news only when the user's own wallet service signed it, where that is known
  const isZap = (event: NostrEvent) => {
    const zap = readReceipt(event, pubkey, receiptKey, verifyEvent);
    return !!zap && (zap.sure || !receiptKey) && !(zap.by && (blocked.has(zap.by) || muted.includes(zap.by)));
  };
  return {
    hex,
    blocked,
    welcome,
    isMessage: (message: DecryptedMessage) => welcome(idsOfMessage(message), message.from) || (!!given && isAsking(given, message, pubkey)),
    isNews: (event: NostrEvent) => event.tags.some(t => t[0] === 'p' && t[1] === pubkey) && (event.kind !== 9735 || isZap(event)) && event.pubkey !== pubkey && !blocked.has(event.pubkey) && !muted.includes(event.pubkey) && verifyEvent(event),
  };
}

// Answers, mentions, reactions, reposts and zaps, and messages of the old kind, from a relay
async function take(pubkey: string, events: NostrEvent[], since?: number): Promise<void> {
  if (events.length === 0) return;
  const { isNews, welcome } = await whatIsNews(pubkey);
  await takeNews(pubkey, events, since ?? await newsSince(pubkey), isNews, async fresh => {
    const posts = fresh.filter(event => event.kind !== 4);
    await addTold(pubkey, posts);
    await tell(pubkey, posts, fresh.filter(event => event.kind === 4 && welcome([event.pubkey], event.pubkey)).length);
  });
}

const checkNotifications = oneAtATime(async () => {
  const pubkey = await getActivePubkey();
  if (!pubkey) return;

  // Keepalive: prevent MV3 service worker from terminating during async WebSocket ops
  const keepalive = setInterval(() => {
    chrome.storage.session.set({ _ka: Date.now() }).catch(() => { /* ignore */ });
  }, 4000);

  try {
    // Run migration before reading per-account keys so they exist for this session.
    await runMigrationIfNeeded(pubkey);
    const since = await newsSince(pubkey);
    const relays = await getReadRelays(pubkey);
    const messages = async () => {
      const { hex, blocked, isMessage } = await whatIsNews(pubkey);
      await tell(pubkey, [], await countNewMessages(pubkey, hex, relays, blocked, isMessage));
    };
    // Each relay counts as soon as it has answered, and none waits for a slow one
    await Promise.all([
      messages(),
      ...relays.slice(0, MAX_NEWS_RELAYS).map(async url => take(pubkey, await askRelayForNews(url, pubkey, since), since)),
    ]);
  } finally {
    clearInterval(keepalive);
  }
});

// --- hearing news at once ---

// While Chrome is open the user's relays say by themselves what is new. The look every few minutes stays for what they
// leave out, and it opens the lines again when Chrome stopped the background.
const OVERLAP_SECONDS = 600; // what came while a line was down comes with the next one. What is known is not told again.
let online: { key: string; wake: () => void; stop: () => void } | null = null;

const stayTuned = oneAtATime(async () => {
  const pubkey = await getNotifyNumber() || await getNotifyPopups() ? await getActivePubkey() : null;
  const [hex, all] = pubkey ? await Promise.all([getActivePrivHex(), getReadRelays(pubkey)]) : [null, []];
  const relays = all.slice(0, MAX_NEWS_RELAYS);
  const inboxes = pubkey ? await messageRelays(pubkey, all) : [];
  const key = JSON.stringify([pubkey, !!hex, relays, inboxes]);
  if (online?.key === key) {
    online.wake();
    return;
  }
  online?.stop();
  online = null;
  if (!pubkey) return;
  const onNews = together<NostrEvent>(events => { take(pubkey, events).catch(() => { /* found again at the next look */ }); });
  const onWraps = together<NostrEvent>(wraps => {
    whatIsNews(pubkey)
      .then(async ({ hex: now, blocked, isMessage }) => tell(pubkey, [], await countAmong(wraps, pubkey, now, blocked, isMessage)))
      .catch(() => { /* they stay under Messages */ });
  });
  const own = hex ? hexToBytes(hex) : null;
  online = {
    key,
    ...stayOnLine([
      ...relays.map((url): Line => on => listen(url, newsFilter(pubkey, Math.floor(Date.now() / 1000) - OVERLAP_SECONDS), null, { ...on, onEvent: onNews })),
      ...inboxes.map((url): Line => on => listenForWraps(url, pubkey, own, messagesSince(), { ...on, onEvent: onWraps })),
    ]),
  };
});
const hearNews = () => { stayTuned().catch(() => { /* tried again at the next alarm */ }); };

// Reminders on notes to oneself. The user set each one, so they come also with the other pop-ups turned off.
async function lookAtReminders(): Promise<void> {
  await tellReminders(await allPubkeys(), count => {
    chrome.notifications.create(`${REMINDER_ID}${Date.now()}`, {
      type: 'basic', iconUrl: ICON_URL, title: count === 1 ? 'Reminder' : `${count} reminders`,
      message: count === 1 ? 'A note to yourself is waiting for you.' : 'Notes to yourself are waiting for you.',
    });
  });
}

// Posts that the user chose a time for. They are signed, so this works with the account locked too.
const allPubkeys = async () => (((await chrome.storage.local.get(ACCOUNTS_KEY))[ACCOUNTS_KEY] as AccountsStore | undefined)?.accounts ?? []).map(a => a.pubkey);

let sending = false;
async function sendWhatIsDue(): Promise<void> {
  if (sending) return;
  sending = true;
  try {
    const outcome = await sendScheduled(await allPubkeys(), async (pubkey, event) => {
      const urls = (await getSavedRelays(pubkey)).filter(r => r.write).map(r => r.url);
      const hex = await getActivePubkey() === pubkey ? await getActivePrivHex() : null;
      const took = await deliver(urls, event, hex ? hexToBytes(hex) : undefined);
      if (took > 0) {
        chrome.runtime.sendMessage({ type: POST_OUT, pubkey, event }).catch(() => { /* no page of Nostru is open */ });
        if (event.kind === HIGHLIGHT_KIND && await getPageComments()) await keepOnPages(pubkey, [event]).catch(() => { /* found at the next look */ });
      }
      return took;
    });
    const say = (title: string, message: string) => chrome.notifications.create(`scheduled-${Date.now()}-${title.length}`, { type: 'basic', iconUrl: ICON_URL, title, message });
    // That something did not go out matters also to those who want no pop-ups
    if (outcome.missed) say('A post did not go out', 'Chrome was closed at that time. Open Drafts in Nostru to post it now, or choose another time.');
    if (outcome.refused) say('A post is still waiting', 'None of your relays took it. Nostru tries again every few minutes.');
    if (outcome.sent && await getNotifyPopups()) say(outcome.sent === 1 ? 'Your post is out' : `${outcome.sent} posts are out`, 'Nostru sent it to your relays.');
  } finally {
    sending = false;
  }
  await setScheduledAlarm(await allPubkeys());
}

// Posts with a video. It goes up in a page that nobody sees, and the post goes out after it, also with the panel closed.
function tellOfVideo(what: 'waits' | 'failed', why = ''): void {
  const [title, message] = what === 'waits'
    ? ['Your video is there', 'The post goes out as soon as you open your account in Nostru.']
    : ['A post did not go out', `${why} It is among your drafts.`.trim()];
  chrome.notifications.create(`upload-${Date.now()}`, { type: 'basic', iconUrl: ICON_URL, title, message });
}

const sendVideos = oneAtATime(async () => {
  const ready = await lookAtUploads({
    pubkeys: allPubkeys,
    sign: async (pubkey, event) => {
      if (await getActivePubkey() !== pubkey) return null;
      const [hex, remote] = await Promise.all([getActivePrivHex(), getActiveRemote()]);
      if (hex) return finalizeEvent(event, hexToBytes(hex));
      if (!remote) return null;
      const keepalive = setInterval(() => { chrome.storage.session.set({ _ka: Date.now() }).catch(() => { /* ignore */ }); }, 20_000);
      try { return await signRemote(remote, event); } finally { clearInterval(keepalive); }
    },
    marked: async (pubkey, id) => {
      const secret = await getActivePrivHex() ?? await getActiveRemote().then(remote => remote && bytesToHex(remote.clientKey));
      if (secret && await getActivePubkey() === pubkey) await markScheduled(pubkey, secret, id, true);
    },
    tell: tellOfVideo,
  });
  if (ready) await sendWhatIsDue();
});
const lookForVideos = () => { sendVideos().catch(() => { /* tried again at the next alarm */ }); };

// What a click on the icon opens. With the side panel, Chrome opens it and onClicked does not fire.
async function applyOpenIn(): Promise<void> {
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: (await getOpenIn()) === 'panel' });
}

// --- comments on web pages ---

async function lookForPageComments(freshMs?: number): Promise<void> {
  const active = await getActivePubkey();
  const pubkey = await getPageComments() ? active : null;
  if (active && !pubkey) await forgetPages(active);
  await numberTabs(); // what is known already, or nothing when it is turned off
  if (!pubkey) return;
  await refreshPages(pubkey, await getReadRelays(pubkey), freshMs);
  const news = await newOnPages(pubkey);
  if (news.length > 0) await tell(pubkey, news, 0);
  await numberTabs();
}

async function getNews(): Promise<News> {
  const pubkey = await getNotifyNumber() ? await getActivePubkey() : null;
  return pubkey ? newsOf(await getUnread(pubkey)) : NO_NEWS;
}

async function numberTabs(): Promise<void> {
  await showBadges(await getPageComments() ? await getActivePubkey() : null, await getNews());
}

async function badgeFor(tabId: number): Promise<void> {
  const [tab, pubkey] = [await chrome.tabs.get(tabId), await getPageComments() ? await getActivePubkey() : null];
  await showBadge(tab, pubkey, await getNews());
  await markTab(tab, pubkey);
}

// --- automatic lock ---

const LOCK_ALARM = 'lock-later';
let scansRunning = 0;
let lastScanEnd = 0;

async function lockWhenIdle(): Promise<void> {
  // A long scan runs in parts. The minute after each part belongs to it too.
  const busy = scansRunning > 0 || Date.now() - lastScanEnd < 60_000 || await anyGoing(await allPubkeys());
  if (await lockIfIdle(busy, isOnAir) === 'later') await chrome.alarms.create(LOCK_ALARM, { delayInMinutes: 1 });
}

// --- background entrypoint ---

export default defineBackground(() => {
  howItWent().then(how => (how ? openUpdate(how) : undefined)).catch(() => { /* the version stands in Settings too */ });
  applyOpenIn().catch(() => { /* Chrome keeps the last choice */ });
  applyClipMenu().catch(() => { /* Chrome keeps the last menu */ });
  // Code that runs in web pages cannot read what Nostru saves
  chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => { /* tried again at the next start */ });
  chrome.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => { /* Chrome does so by itself */ });
  applySites().catch(() => { /* tried again at the next start */ });
  onAccess(() => {
    applySites().catch(() => { /* tried again at the next start */ });
    lookForPageComments(60_000).catch(() => { /* tried again at the next alarm */ });
  });
  watchIdle().catch(() => { /* Chrome keeps the last interval */ });
  chrome.idle.onStateChanged.addListener(state => {
    if (state !== 'active') lockWhenIdle().catch(() => { /* tried again when the state changes */ });
    else hearNews(); // after the computer slept every line is gone
  });
  hearNews();
  lookForPageComments().catch(() => { /* tried again at the next alarm */ });
  lookAtReminders().catch(() => { /* tried again at the next alarm */ });
  sendWhatIsDue().catch(() => { /* tried again at the next alarm */ });
  lookForVideos();
  chrome.tabs.onActivated.addListener(({ tabId }) => { badgeFor(tabId).catch(() => { /* the tab was closed */ }); });
  chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (change.url || change.status === 'complete') badgeFor(tabId).catch(() => { /* the tab was closed */ });
  });
  chrome.storage.session.onChanged.addListener(changes => {
    if ('nostru:session' in changes) { hearNews(); lookForVideos(); } // locked, it may not use the key any more
    if (!Object.keys(changes).some(key => key.startsWith('nostru:pageCounts:'))) return;
    getPageComments().then(on => (on ? getActivePubkey() : null)).then(async pubkey => { await numberTabs(); await markTabs(pubkey); }).catch(() => { /* shown at the next page */ });
  });
  chrome.storage.local.onChanged.addListener(changes => {
    if (Object.keys(changes).some(key => key.startsWith(scheduledKey('')))) allPubkeys().then(setScheduledAlarm).catch(() => { /* tried again at the next alarm */ });
    if (Object.keys(changes).some(isUploadsKey)) lookForVideos();
    if (Object.keys(changes).some(key => key.startsWith(remindersKey('')))) lookAtReminders().catch(() => { /* tried again at the next alarm */ });
    if (Object.keys(changes).some(key => key.startsWith('notif_unread:'))) numberTabs().catch(() => { /* shown at the next page */ });
    if (Object.keys(changes).some(key => /^(?:wot|blocks|mutes):/.test(key))) {
      getPageComments().then(on => (on ? getActivePubkey() : null)).then(pubkey => (pubkey ? recount(pubkey) : undefined)).catch(() => { /* counted again at the next look */ });
    }
    if (ACCOUNTS_KEY in changes || 'settings' in changes || Object.keys(changes).some(key => /^(?:relays|dmRelays):/.test(key))) hearNews();
    const { oldValue: before, newValue: after } = changes[ACCOUNTS_KEY] ?? {};
    for (const { pubkey } of (before as AccountsStore | undefined)?.accounts ?? []) {
      if ((after as AccountsStore | undefined)?.accounts.some(a => a.pubkey === pubkey)) continue;
      forgetPages(pubkey).catch(() => { /* it is gone when the browser closes */ });
      forgetTold(pubkey).catch(() => { /* it is gone when the browser closes */ });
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

      if (msg.type === LOOK) {
        checkNotifications().catch(() => { /* tried again at the next alarm */ });
        return;
      }

      if (msg.type === 'uploads:done' || msg.type === 'uploads:failed') {
        takeUploadNews(msg, tellOfVideo).then(() => sendResponse({ result: true }), () => sendResponse({ result: false }));
        return true;
      }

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

  chrome.tabs.onRemoved.addListener(tab => approvals.tabClosed(tab));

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
      hearNews();
      checkNotifications().catch(() => { /* silent failure */ });
      lookForPageComments().catch(() => { /* tried again at the next alarm */ });
    }
    if (alarm.name === ALARM_NAME) lookForVideos();
    if (alarm.name === SCHEDULED_ALARM || alarm.name === ALARM_NAME) sendWhatIsDue().catch(() => { /* tried again at the next alarm */ });
    if (alarm.name === REMINDER_ALARM || alarm.name === ALARM_NAME) lookAtReminders().catch(() => { /* tried again at the next alarm */ });
    if (alarm.name === LOCK_ALARM) lockWhenIdle().catch(() => { /* tried again when the state changes */ });
  });

  // Open sidepanel when a notification is clicked
  chrome.notifications.onClicked.addListener(id => {
    void chrome.notifications.clear(id);
    if (id.startsWith(REMINDER_ID)) void askForNotes();
    chrome.windows.getLastFocused({ populate: false }, win => {
      if (win?.id) chrome.sidePanel.open({ windowId: win.id }).catch(() => { /* ignore */ });
    });
  });

  // Trigger first check immediately after install/update
  chrome.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === chrome.runtime.OnInstalledReason.INSTALL) void startSimple().catch(() => { /* then all is in sight */ }).then(openWelcome);
    // Before 0.1.41 Nostru had access to all websites from the start
    if (reason === chrome.runtime.OnInstalledReason.UPDATE) giveBack().catch(() => { /* Chrome shows it in the details of Nostru */ });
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

  // With the account's key in a signer app, only the scan key of another wallet can be read here
  const remote = req.paymentMode === 'watched' ? await getActiveRemote() : null;
  const privHex = remote ? bytesToHex(remote.clientKey) : await getActivePrivHex();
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
    if (!keys.spendPriv) throw new Error('The key for this money is in your other wallet. Spend it there.');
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
  remember: async (r, decision) => {
    // Locked, switched or turned off while the window was open: then the answer counts for nothing later
    const open = r.action === 'identity' || !!(await getActivePrivHex()) || !!(await getActiveRemote());
    if (open && await getSitesOn() && await getActivePubkey() === r.pubkey) await rememberDecision(r.pubkey, r.origin, r.action, decision);
  },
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
    tab: sender.tab?.id,
  });

  // Read again: the approval may have taken minutes
  if (!(await getSitesOn())) throw new Error('Nostru is turned off for websites');
  const pubkeyNow = await getActivePubkey();
  const remote = needsKey ? await getActiveRemote() : null;
  if (remote) {
    if (remote.pubkey !== pubkey) throw new Error('Account changed during approval');
    // Chrome may stop an idle service worker after 30 s, and the user may need longer on the phone
    const keepalive = setInterval(() => {
      chrome.storage.session.set({ _ka: Date.now() }).catch(() => { /* ignore */ });
    }, 20_000);
    try {
      return await whileSiteWaits(new URL(origin).host, action, () => executeRemote(msg.method, msg.params, remote));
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
