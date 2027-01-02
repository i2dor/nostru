import type { Target } from './context/GoContext';

export interface NostruFunction { label: string; about: string; words: string; target: Target }

const settings = (page: Extract<Target, { to: 'settings' }>['page']): Target => ({ to: 'settings', page });

// What Settings has, so that nobody has to know on which of its pages something stands
export const SETTINGS: NostruFunction[] = [
  { label: 'How much you see', about: 'Simple, Standard or Nostr genius', words: 'level levels mode beginner simple standard genius menu more less', target: settings('level') },
  { label: 'Theme and color', about: 'Appearance', words: 'dark light black look accent night', target: settings('looks') },
  { label: 'Text size', about: 'Appearance', words: 'font larger smaller letters big read', target: settings('looks') },
  { label: 'Where the menu stands', about: 'Appearance', words: 'menu left right top side', target: settings('looks') },
  { label: 'Compact', about: 'Appearance', words: 'space dense smaller', target: settings('looks') },
  { label: 'Two columns', about: 'Appearance', words: 'column side by side split pane next beside', target: settings('looks') },
  { label: 'Full width', about: 'Appearance', words: 'wide layout column', target: settings('looks') },
  { label: 'Status under names', about: 'Appearance', words: 'status statuses people follow doing', target: settings('looks') },
  { label: 'Discreet mode', about: 'Appearance', words: 'blur hide amounts privacy eye', target: settings('looks') },
  { label: 'Open Nostru in the side panel or in a tab', about: 'Appearance', words: 'panel tab icon click', target: settings('looks') },
  { label: 'Change password', about: 'Account and keys', words: 'security', target: settings('account') },
  { label: 'Secret key', about: 'Account and keys', words: 'nsec ncryptsec backup export reveal save key private', target: settings('account') },
  { label: 'Move the key to your phone', about: 'Account and keys', words: 'amber signer android nip-46 bunker', target: settings('account') },
  { label: 'Lock by itself', about: 'Account and keys', words: 'timeout minutes auto-lock', target: settings('account') },
  { label: 'Export or import settings', about: 'Account and keys', words: 'backup file transfer move computer', target: settings('account') },
  { label: 'Pop-ups and the number on the icon', about: 'Notifications', words: 'notifications alerts badge popups', target: settings('notifications') },
  { label: 'Web of trust', about: 'Feed, filters, translation', words: 'network wot strangers', target: settings('feed') },
  { label: 'Spam filter', about: 'Feed, filters, translation', words: 'spam junk', target: settings('feed') },
  { label: 'Hidden words', about: 'Blocked and muted', words: 'mute hashtag filter keyword', target: settings('people') },
  { label: 'Translation', about: 'Feed, filters, translation', words: 'translate translator language languages foreign messages', target: settings('feed') },
  { label: 'The name of Nostru on your posts', about: 'Feed, filters, translation', words: 'via client app tag', target: settings('feed') },
  { label: 'Sensitive posts', about: 'Feed, filters, translation', words: 'nsfw cover warning', target: settings('feed') },
  { label: 'Find, archive or delete messages', about: 'Messages', words: 'dm conversations search sort order archive delete unread requests', target: { to: 'place', place: 'messages' } },
  { label: 'Post with a right click', about: 'Web pages', words: 'context menu', target: settings('web') },
  { label: 'Comments on web pages', about: 'Web pages', words: 'highlights page site', target: settings('web') },
  { label: 'Connected sites', about: 'Web pages', words: 'sign in login websites permissions nip-07 window.nostr', target: { to: 'screen', screen: 'permissions' } },
  { label: 'Relays', about: 'Relays and servers', words: 'servers wss connection nip-65', target: settings('servers') },
  { label: 'Picture servers', about: 'Relays and servers', words: 'blossom upload media photos videos', target: settings('servers') },
  { label: 'Blocked users', about: 'Blocked and muted', words: 'block people', target: { to: 'screen', screen: 'blocked' } },
  { label: 'Muted users', about: 'Blocked and muted', words: 'mute people silence', target: { to: 'screen', screen: 'muted' } },
];

export const FUNCTIONS: NostruFunction[] = [
  { label: 'Live', about: 'Who is live now, and what was announced', words: 'lives stream streaming watch video', target: { to: 'place', place: 'live' } },
  { label: 'Go live', about: 'With your camera, microphone or screen', words: 'stream broadcast camera guests start webrtc', target: { to: 'go-live' } },
  { label: 'Comment on a web page', about: 'What people say about the page next to Nostru', words: 'comments site website article page video highlight discuss talk moment', target: { to: 'page' } },
  { label: 'Web talk', about: 'Web pages with the newest comments', words: 'comments web pages site list network people talk about', target: { to: 'place', place: 'pages' } },
  { label: 'Notes to yourself', about: 'Private, with labels and checklists', words: 'notes todo checklist private memo bold format headings lists voice record microphone link', target: { to: 'place', place: 'notes' } },
  { label: 'Reminders', about: 'In the notes to yourself', words: 'remind alarm later', target: { to: 'place', place: 'notes' } },
  { label: 'Wallet', about: 'Lightning and Silent Payments', words: 'zap zaps sats bitcoin pay money lightning nwc balance silent payments', target: { to: 'place', place: 'wallet' } },
  { label: 'Your status', about: 'One line next to your name, on your profile', words: 'status away busy doing listening music mood presence', target: { to: 'own-profile' } },
  { label: 'Ways to pay you', about: 'Bitcoin, Lightning and others on your profile', words: 'payment address addresses payto bitcoin lightning monero paypal revolut cash donate tip receive', target: { to: 'pay-targets' } },
  { label: 'Web bookmarks', about: 'Web pages that you and others recommend, in Saved', words: 'bookmark bookmarks links pages recommend share site', target: { to: 'place', place: 'saved' } },
  { label: 'Saved posts', about: 'What you bookmarked', words: 'bookmark bookmarks', target: { to: 'place', place: 'saved' } },
  { label: 'Drafts', about: 'Also the posts that wait for their time', words: 'draft scheduled', target: { to: 'place', place: 'drafts' } },
  { label: 'Same messages on all your computers', about: 'In Messages, under your conversations', words: 'sync synchronize read archived devices everywhere computers', target: { to: 'place', place: 'messages' } },
  { label: 'Same drafts on all your computers', about: 'In Drafts', words: 'sync synchronize devices everywhere computers articles', target: { to: 'place', place: 'drafts' } },
  { label: 'Post a picture or a video', about: 'In a new post', words: 'photo image clip movie upload attach file', target: { to: 'write' } },
  { label: 'Record a voice post', about: 'In a new post, press the microphone', words: 'voice audio sound microphone record speak talk', target: { to: 'write' } },
  { label: 'Make a poll', about: 'In a new post', words: 'poll polls vote question survey', target: { to: 'write', wish: 'poll' } },
  { label: 'Write an article', about: 'A long text, with headings, pictures and links', words: 'long form blog markdown bold format essay editor', target: { to: 'write-article' } },
  { label: 'Post it later', about: 'A new post, at a time you choose', words: 'schedule scheduled time date', target: { to: 'write', wish: 'later' } },
  { label: 'I am lucky', about: 'A post or a person at random', words: 'random surprise discover explore', target: { to: 'lucky' } },
  { label: 'Popular in your network', about: 'The most liked of the last day', words: 'trending top best hot explore', target: { to: 'popular' } },
  { label: 'People to follow', about: 'Suggestions to start with', words: 'suggestions follow who find friends', target: { to: 'screen', screen: 'suggestions' } },
  { label: 'Add account', about: 'A new one, or one that you have', words: 'account import key login', target: { to: 'screen', screen: 'addAccount' } },
  { label: 'Help', about: 'How everything works', words: 'help guide docs how manual', target: { to: 'screen', screen: 'help' } },
  { label: 'Help Nostru grow', about: 'Tell others, a zap, an idea, a problem, or your vote', words: 'share spread word link invite friend recommend support donate donation tip feedback idea suggestion propose bug report contact thanks', target: { to: 'support' } },
  ...SETTINGS,
];

const wordsOf = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').split(/[^\p{L}\p{N}.-]+/u).filter(Boolean);

// Every word typed has to begin a word of the function. Those that say it in their name come first.
export function findFunctions(typed: string, among: NostruFunction[] = FUNCTIONS, least = 3): NostruFunction[] {
  const text = typed.trim();
  const words = wordsOf(text);
  if (words.length === 0 || words.length > 4 || text.length < least || /^[#@]|^n(pub|ote|event|addr|profile)1|^nostr:|:\/\//i.test(text)) return [];
  const fits = (name: string) => { const have = wordsOf(name); return words.every(w => have.some(h => h.startsWith(w))); };
  return [...among.filter(f => fits(f.label)), ...among.filter(f => !fits(f.label) && fits(`${f.label} ${f.about} ${f.words}`))];
}
