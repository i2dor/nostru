# Nostru

Nostr identity. Bitcoin Silent Payments. Separate keys.

> _"Nostru" is the Romanian word for "ours" — your keys, your identity._

A browser extension (Chrome MV3) that connects your Nostr identity to the Bitcoin network. Read and write Nostr, zap with one click via NWC, and, if you turn it on, receive Bitcoin through Silent Payments with a key made only for payments - all without ever leaving your browser.

---

## Install

**Option 1 — load unpacked (no Chrome Web Store account required)**

1. Download `nostru-<version>-chrome.zip` from [Releases](https://github.com/i2dor/nostru/releases/latest)
2. Unzip it
3. Open `chrome://extensions` → enable **Developer mode** → click **Load unpacked**
4. Select the unzipped folder

**Option 2 — build from source**

```bash
git clone https://github.com/i2dor/nostru
cd nostru
npm ci
npm run build   # output → dist/chrome-mv3/
```

Load `dist/chrome-mv3/` as an unpacked extension.

**Updating.** When there is a new version, Nostru says so at the top and offers **Update**. The first time you allow access to GitHub and choose the folder that you loaded; Chrome asks whether Nostru may write there. Then Nostru gets the archive from GitHub, installs it only if its SHA-256 is the one that the maker signed with their Nostr key, and starts again. The word about the version comes from the relays, so no other server learns that you use Nostru. **Settings** has **Look for a new version** too.

By hand, or from 0.1.39 and older: put the new files in the folder that you loaded, over the old ones, then press the reload arrow on the Nostru card at `chrome://extensions`. Never press **Remove** there: Chrome then deletes your accounts and payment keys. If you load the new version from another folder, Chrome treats it as a separate extension, without your accounts.

**First steps.** After you install it, Nostru opens a welcome page once: pin the icon, click it, then make an account or import your key. A new account is offered people to follow: the maker of Nostru, one account that the maker recommends, and accounts picked at random from those that several well-known people follow. Nobody is picked for you. To open Nostru in a tab instead of the side panel, use **Settings**, **Appearance**, **Open Nostru in**.

---

## What it does

| Feature | Description |
|---------|-------------|
| **Social feed** | Home feed via Nostr outbox model (NDK), with replies, reactions, reposts, quotes, zaps |
| **Profiles** | View any Nostr profile, follow/unfollow, see follower counts and who of the people you follow is among them. In **Edit profile** you upload your avatar and banner from the computer. QR codes for the npub, the Lightning address and the Silent Payments address |
| **Ways to pay you** | Put on your profile where people can pay you (NIP-A3): Lightning, Silent Payments, Bitcoin, a Bitcoin name (BIP-353), Monero, PayPal, Revolut, Cash App or Venmo. Nostru checks each address before it goes out and refuses secret keys. On the profiles of others they stand with a QR code |
| **Answers at a glance** | A speech bubble under every post, with the number of answers, also those to answers |
| **Translation** | Chrome translates posts, articles and private messages on your computer (Chrome 138 or newer), by itself after one click for each language, or only when you ask. The original is a click away; links, names and hashtags stay as they are. You choose into which language, and which ones you read anyway |
| **Which app a post comes from** | An open post says **via** and the name of its app, when the app tells it (NIP-89). Your own posts say **via Nostru**, until you turn that off in **Settings**, **Feed, filters, translation** |
| **Write from anywhere** | A colored button opens the box for a new post over nearly every screen. Put it aside with a click and take it up again where you were |
| **Pictures and videos** | Shows picture posts (NIP-68) and video posts (NIP-71) in the feed, on profiles, in search and inside quotes, with their title, description and content warning. Tries the other servers when a file is gone. Your replies to them are comments (NIP-22) |
| **Post pictures and videos** | Add, paste or drop them into a note, a reply or a comment on a web page. The place, the time and the camera are taken out of the file. On **Post** it goes to several Blossom servers of your choice (kind 10063), and the note names all the copies (NIP-92). A video (MP4, MOV or WebM, up to 100 MB) goes up once, with a bar that shows how far it is, and the servers copy it from each other. You can close Nostru meanwhile: a note with a video goes out by itself once the video is there |
| **Post from any page** | Right-click marked words, a link, a picture or the page itself and choose **Post on Nostr with Nostru**. It goes into a new note with the address of the page, without tracking codes, and a picture brings its description (alt text) along. A video goes in as a link, on YouTube with the moment you were at. You press **Post** yourself |
| **Search** | Finds people while you type: by name, by address such as `name@nostru.net`, or by npub and nprofile. Those you follow come first, then your network, then those whom many follow. Full-text search across posts, articles, pictures, and videos on public search relays. Filter by author, date, who gets the answers (**Replying to**) and your network, and leave out words |
| **Reads, Media, Discover** | **Reads** shows only articles and **Media** only pictures and videos, both from your network. **Search**, before you type, has **I am lucky**, which picks at random a post, an article or a person from your wider network whom you do not follow. It has follow packs (NIP-51): read what a list of people posts, or follow them together. It also has feeds: what your network liked most in the last day, counted on your device, and feeds made by services (NIP-90), asked without your name |
| **Pictures and videos** | As wide as the text, whatever their shape. None is cut: each stands whole, on a blurred copy of itself where its frame is larger. Several share rows. A click shows a picture on the whole screen, the next one in its own size or enlarged, and one more closes it. Zoom with **+** and **-**, the wheel or a pinch, drag to move, arrow keys for the next one |
| **Comments on web pages** | Press **Turn it on** under **Comment on any web page**, above the feed in the side panel; until then it is off, and Nostru has no access to websites. From then on the line **Comment on the open web page** stands there, with the name of the page. Comments of your network come first, and while there are none you see those of everyone. When someone from your network commented on the page you are on (NIP-22), the N on the icon gets a green edge, and the side panel shows them; you can answer or write your own, and share it as a note too. New comments on all pages are downloaded ahead and the addresses are compared on your device, so relays do not learn which pages you visit, only those whose comments you open or that you write about. **Web talk**, in the menu, lists the newest ones, and you hear about it when someone writes on a page where you commented. Next to a video, a button puts the moment in your comment, and a press on it takes others there. Right-click the Nostru icon or the page and choose **Comment on this page** to have the side panel next to it, also when you use Nostru in a tab |
| **Author of a page** | Above the comments of a page, Nostru says when the page has a Nostr account and lets you follow its author. It says where it found the account (in the page, in its address, or named by the website, NIP-05) and whether the profile names the site too. It reads the page on your device; relays are asked for the profile only after you click |
| **Web bookmarks** | Recommend a web page to everyone, with a title, a few words and topics (NIP-B0), from the comments of the page or in **Saved**, **Web pages**, and see what the people you follow recommend. Yours can be changed, deleted and searched. They are public; for yourself alone, save the page to your notes |
| **Highlights** | Mark words on a page whose comments are open, and press **Highlight**. Or right-click them, **Post on Nostr with Nostru** and tick **Highlight it** (NIP-84), with a comment if you like. With comments on web pages turned on, you see what your network highlighted on the page you are on: press **Show on the page** in the side panel, or let Nostru color it by itself (off at first, since a site could notice). Highlights also show in the feed and on profiles |
| **Your network** | The Global feed shows the people you follow and the people close to them; **Everyone** in the funnel turns the filter off. If you follow nobody yet, it shows popular accounts |
| **Feed filters** | The funnel above the feed: choose which kinds of posts Following and Global show, hide posts by words, phrases or hashtags, and cover, hide or show sensitive posts (NSFW), as marked by their authors |
| **Read articles** | Comment, repost, quote, like and zap an article under its title. Comments to older versions are there too |
| **Write articles** | Long texts (NIP-23) with headings, bold, lists, quotes, links, code and pictures, by button or as Markdown, with a preview. Title, cover, summary and topics. Saved encrypted on your computer while you write, with the pictures, which go out only when you publish; change or delete an article after it is out. **More**, **Write an article**. Notes to yourself have the same formatting. Short posts stay plain text, as in every Nostr app. Not in sight at **Simple** |
| **Drafts and posting later** | Keep as many drafts as you like, with their pictures, encrypted on your computer. Turn on **Same drafts on all your computers** in **Drafts** to have them everywhere, articles too: encrypted copies go to your relays (NIP-37). Or choose the day and the hour for a post: Nostru signs it at once and sends it then, also with the account locked. Chrome has to be running; if it was closed, the post goes out at the next start, within a day |
| **Voice posts** | Record up to a minute in a new post or an answer (NIP-A0), and listen before you post. With words it is an ordinary post that every app shows. Voices of others play in the feed with a drawing of the sound, and load only when you press **Play** |
| **Status** | One line next to your name (NIP-38): what you do, read or listen to, with a link and an end if you like. The status of the people you follow stands under their names in posts, and that can be turned off |
| **Polls** | Ask a question with up to 10 answers (NIP-88), open for an hour up to a month or without an end, and vote in the polls of others. Results for everyone and for your network alone, counted on your device. Votes are public |
| **Lives** | Watch the lives of your network and of others (NIP-53) in **Live**, search them, write in their chat and zap the host. The video plays in the panel, in a recent Chrome, and starts only when you press **Watch**. Or **go live** yourself, with the camera, the microphone or your screen: the video goes straight from your computer to up to 8 people that you follow, or that you let in when they ask, with no server in between (WebRTC). **Tell people** posts a link to it, zaps show as bubbles over the picture, and reactions need no signature. Up to 5 guests can come on the screen, as in a video call, and you decide who is seen, heard and shown large |
| **Help Nostru grow** | One page under **More**, without pop-ups or reminders: an idea, a problem or a thank you goes to the account of Nostru as an encrypted private message, a poll shows there when there is one, a link and a ready post help to tell others, and whoever wants to can send sats by Lightning or to a Silent Payments address |
| **Badges** | The first users of Nostru get badges (NIP-58): **Last Block 2026**, **Genesis**, **The 100**, **Inner Circle** and **Bug Hunter**. The maker of Nostru gives them by hand and signs them, so nobody can make one up. You see the rarest one beside a name and all of them on the profile. The account of Nostru itself, nostru@nostru.net, and that of its maker have marks of their own. Yours you can take off, or show in other apps too |
| **Lightning invoices** | An invoice in a post or a private message shows its amount, what it is for and until when it can be paid. Pay it from the connected wallet, after a second click, or with its QR code |
| **Direct messages** | NIP-17 private messages: relays do not see who wrote them, and they go to the relays that the other person chose (kind 10050). Before you publish your own list, Nostru asks each relay whether it takes messages for you, since many paid ones refuse them; **Check them** asks again. Old NIP-04 messages work too; before you start such a conversation, Nostru tells you what relays see. Sends a post to someone too, from its **...** menu. Answer one message, react to it, and send GIFs; reactions travel as private as the messages. Strangers wait under **Message requests**, without a notification; **Delete all** clears them. Find a word or a name, choose the order, see what you have not read, archive a conversation until something new comes, or delete it: here, and with a request to your relays, which not all of them follow (NIP-09, NIP-59). Edit a message that you sent, or delete one for you or for everyone, as far as the app of the other person goes along. Let your messages in a conversation disappear after 1 hour, 1 day, 1 week or 30 days: Nostru takes them away then, and so do relays and apps that follow the rule (NIP-40). Groups of up to 10 people besides you, with a name if you like. Files of up to 20 MB, encrypted on your device (AES-GCM, kind 15) before they go, under a key made for that one file, to Blossom servers that take encrypted files. **Notes to yourself** go only to your own relays, with an encrypted copy on your computer: labels, pins, checklists, reminders, an archive and a search; save posts, messages and web pages there, and see your notes about a page when you open it. Bring more people into a group by picking them, or with a link: who has it asks, and you let them in. They see only what is written from then on. Turn on **Same messages on all your computers** under the conversations to have what you read, pin, archive or delete, and your links to groups, on each of them: encrypted copies go to your relays (NIP-78) |
| **NWC wallet** | One-click Lightning zaps via Nostr Wallet Connect; balance display. The receipt of a zap goes to your relays and to those that the other person reads. **Private zaps**: everyone sees the amount, only whoever gets it sees your name and your comment, as in Damus and Amethyst |
| **Mutes, bookmarks and blocks** | Whom you mute and what you save is encrypted for you alone (NIP-51), and follows you to other apps that know private lists. Changes made in other apps come here too. The block list stays on this computer |
| **Key on your phone** | Optional: the secret key stays in a signer app such as Amber (NIP-46, scan a code) and never enters the browser; you approve there what you sign. Private messages work too: the phone opens them for Nostru when you press **Open my messages**. Silent Payments work with the scan key of another wallet. For an account already in Nostru: **Settings**, **Account and keys**, **Move this key to your phone** |
| **NIP-07 bridge** | Signs for Nostr web apps. Asks per site, per account and per type of action; for sensitive actions (profile, follow list, deletions, relays, sign-ins, payment address) it asks every time |
| **Silent Payments** | Off by default. Turn it on and you get a BIP-352 address (`sp1...`) made from its own payment key, separate from your Nostr key. It goes on your profile only when you put it there |
| **Payment scanning** | Finds incoming Silent Payments through a small program on your computer (no cloud key exposure) |
| **Sweep** | Builds and optionally broadcasts a signed sweep transaction entirely locally |
| **GIFs** | Right-click a GIF on any page, choose **Keep this GIF in Nostru**, and use it in posts, answers and messages. The collection stays on your device, and nobody learns what you look for |
| **Emojis** | A button next to the GIFs, in posts, answers, comments on pages and messages, with a search and the ones you used last |
| **How much you see** | Three levels: **Simple**, with the feed, notifications, messages and search; **Standard**, also with lives, notes, the wallet and polls; and **Nostr genius**, with everything in sight. A new installation starts simple and offers more after some days of use, counted on your computer only. A level hides nothing for good: the rest is under **More**, and **Search** finds every function by its name |
| **Your look** | Light, dark, black or like your computer; six colors, four text sizes and a compact view. The menu on top, on the left or on the right, and the full width of a tab. In a tab, what you open stands next to the list that you came from, and **Keep open** holds it there, for example a live or your notes, while you go on; **Two columns** in **Settings** turns this off. **Discreet mode** blurs messages and amounts until the mouse is on them |
| **Notifications** | Answers, mentions, reactions, zaps and private messages, at once while Chrome is open, also with Nostru closed. They stand by day, and answers, reactions and zaps also alone. Shows their number on the Nostru icon, in the color of their kind, and a pop-up. When several kinds are new, the number is red and the strokes of the N take their colors; both can be turned off in **Settings**, **Notifications** |

---

## What it does NOT do

| What | Why |
|------|-----|
| Store your private key unprotected | Each account is saved encrypted with its own password (NIP-49). The unlocked key stays only in `chrome.storage.session` (cleared when you lock Nostru or close the browser) |
| Send your scan key to any server | The scan private key is derived in-memory in the extension and passed only to the local native host process via Chrome Native Messaging - never over the network |
| Make a payment address from your npub | Older versions showed one for every account, without asking its owner. Now a profile shows only the address that its owner published |
| Broadcast transactions automatically | Broadcasting is always an explicit user action with a dedicated button |
| Collect telemetry | Zero analytics, zero beacons, zero third-party scripts |
| Use cloud scanning | Scanning runs locally via `host.py` using a user-configured index server only for block data (tweaks), never for private keys |
| Expose transaction history | Silent Payment outputs are unlinkable on-chain; no xpub or address reuse |

---

## Silent Payments: off by default, with their own key

A Silent Payment address (`sp1...`, BIP-352) is one address that you can give to everyone. Each payment lands on a different address on the blockchain, so nobody can add up what you received.

| In Nostru | What it means |
|-----------|---------------|
| **Off until you turn it on** | Open **Wallet**, then **Silent Payments**, and press **Turn on Silent Payments**. Until then Nostru makes no payment address for you. |
| **A key only for payments** | The payment key is random and has nothing to do with your Nostr key. Nobody can compute this address from your npub, and your nsec alone cannot spend the money. |
| **You save it yourself** | The payment key starts with `nostrupay1`. **Your nsec and your password do not bring it back.** Nostru shows the address only after you press **I saved it, show my address**. |
| **You decide who sees it** | The address is not on your profile until you press **Put on my profile**. Nostru then publishes it as a kind 30352 event ([NIP-352](docs/nip-352.md)), and anyone who opens your profile can pay you. |
| **You can change it** | **New address** makes a new address with its own payment key, and **Use a saved payment key** switches to the address of a key that you paste. Nostru keeps the keys you used before, so you can still find payments to the older addresses. |
| **The key can stay outside** | **Use another wallet** takes the scan key (`spscan1...`, BIP-392) of another Silent Payments wallet, for example one on a phone without internet. Nostru then finds the payments and cannot spend them: only that wallet can. This also works when your Nostr key is in a signer app. With only an address (`sp1...`), Nostru shows it to others and you look for the payments in that wallet. |
| **You can stop** | **Remove from profile** takes the address off, and **Turn off** switches the feature off. Relays and people may keep a copy of the address, so money can still arrive there. Nostru keeps the keys. |

How the address is made from the payment key `d`, where `P = d * G` (even Y, per BIP-340):

    ScanPub  = P + tagged_hash("nostr-sp/scan",  P_compressed) * G
    SpendPub = P + tagged_hash("nostr-sp/spend", P_compressed) * G
    address  = bech32m([0x00] + ScanPub_33 + SpendPub_33)      # sp1...

The published event also names `P` (`payment_pubkey`). With it, whoever has the scan private key can work out the payment key, so the scan key is as sensitive as the payment key itself.

### The older address, made from your npub

The first versions of Nostru used the same formula on the Nostr key itself (Nostr Silent Payments, NSP). Anyone could compute that address from your npub, without asking you, and you could not stop it without changing your npub. Nostru no longer shows or publishes it, but two things remain true:

- **The address can still be computed.** Other apps may still show it, and people may have saved it. Money sent there belongs to the holder of the nsec.
- **You can still find and move that money.** In **Wallet**, **Silent Payments**, choose **Old: from your npub** under **Look for payments to**. The addresses made with "Det." in older versions are in the same list. If Silent Payments are off, press **Look for payments to an older address** first.

If an old address is still on your profile, the same screen shows it, with **Remove from profile**.

---

## Trade-offs

**What you gain**

| | Why it matters |
|---|---------------|
| Your consent | Nobody gets a payment address for you unless you make one and give it out. |
| Separate keys | A stolen nsec alone does not open your payments, and you can change the payment key without losing your npub and your followers. |
| On-chain unlinkability | Several payments to the same address produce unrelated P2TR outputs. Chain analysis cannot cluster them. |
| No custodian, no channel | Unlike Lightning, no channel liquidity or online node is required to receive. |

**What you give up**

| | Why it matters |
|---|---------------|
| One more key to save | If you lose the payment key and the browser data, the money on that address is lost. |
| Reach | People can pay you only if you publish the address or send it to them. |
| Unwanted money | Once the address is public, anyone can pay it, including with illicit funds, and you cannot refuse. Tim Bouma called this **receiver culpability**. |
| Sender deniability | If the address is tied to your real name, now or later, whoever paid it is tied to you as well. Tim Bouma called this **donor entrapment**. |
| Scan key sensitivity | Whoever gets the scan key sees all payments to that address, and may be able to work out the payment key. |
| Local software | Nostru needs a local Python process (`host.py`) for scanning. A pure browser implementation is not possible without sending the scan key to a server. |
| Index server dependency | Scanning requires per-block tweak data from an index server. The default server sees your IP and scan range. A self-hosted alternative removes this. |
| Start block | If you do not know when you first gave out the address, the scan must start earlier, which takes longer. |

---

## Why an extension and not a website

Silent Payment scanning requires a scan private key that is as sensitive as the payment key itself. A website - even one served over HTTPS or from localhost - cannot handle this safely. A browser extension can.

| Capability | Extension | Website |
|------------|-----------|---------|
| Memory-only key storage inaccessible to page scripts | `chrome.storage.session` | No equivalent; JS globals are reachable by any injected script |
| Talk to a local native process | `chrome.runtime.connectNative()` | Not available - this API is extension-only |
| Inject a NIP-07 signer into every page | Content scripts with `MAIN` world access | Would require a browser extension anyway |
| Run background tasks without a visible tab | Service worker + `chrome.alarms` | Requires a server or always-open tab |
| Sidebar alongside any web page | `chrome.sidePanel` | Impossible without an extension |
| Permissions for key access, per site, account and action | Own permission store in the extension | No standard equivalent |

**The critical blocker for a website that scans Silent Payments is Native Messaging.** `chrome.runtime.connectNative()` is only callable from extension service workers and extension pages - not from any web origin, not even `localhost`. There is no workaround.

Without Native Messaging, a website that scans Silent Payments has exactly two options:

1. **Send the scan key to a server.** The scan private key is `payment key + tagged_hash(...)` - whoever holds it can monitor every Silent Payment output addressed to you, forever. Giving it to a server converts a privacy-preserving payment protocol into a surveillance tool.

2. **Scan in the browser tab with JavaScript.** BIP-352 scanning requires secp256k1 scalar multiplication for every transaction in every block since the birthday height. At typical network throughput (thousands of transactions per block, hundreds of blocks to scan), this would take hours in a browser tab - and stop the moment the tab closes.

The extension model resolves both problems cleanly:

- The background service worker derives `scan_priv` in-memory from the payment key, which it can read only while the account is unlocked.
- It passes the key directly to the local `host.py` process via a Unix pipe (Chrome Native Messaging). The pipe is private to the OS process pair.
- `host.py` performs the ECDH computation locally, queries only the per-block tweak data (not the key) from the index server, and returns only matching UTXOs.
- The scan key is never written anywhere. If the browser closes mid-scan, it is gone. The exception is a scan key that you paste from another wallet: it is saved encrypted.

This is only possible because the extension has `chrome.runtime.connectNative()`. A website, a PWA, and a local web app served from `file://` or `localhost` all lack this capability.

---

## Why Nostru is a first

**No browser extension has ever combined a Nostr social identity with Bitcoin Silent Payments before.**

What makes it different:

1. **One identity, two keys.** Your Nostr key says who you are. A separate payment key receives the money. The only link between them is the address that you choose to publish, signed with your Nostr key, and you can change it or take it off your profile.

2. **Anyone can pay you privately, if you want.** With the address on your profile, any wallet that supports BIP-352 can pay you, and nothing on the blockchain links two payments to you.

3. **Scan key never leaves your device.** The background service worker derives it from the payment key in-memory and passes it directly to a local Python process (`host.py`) over a Unix pipe (Chrome Native Messaging). That scan key is never written to disk, never logged, never sent over a network. A scan key that you paste from another wallet is saved encrypted, like the payment key.

4. **No blockchain node required.** Scanning uses a lightweight index server (user-configurable) that provides pre-computed per-transaction tweaks. The local host verifies the cryptographic match and only reports UTXOs that belong to you.

5. **Full sweep without third-party signing.** The local host builds and signs the BIP-341 P2TR sweep transaction entirely in Python using zero external dependencies. The extension receives the raw transaction and lets you broadcast it or copy it for manual submission.

The combination - social discovery via Nostr + silent incoming payments + local-only signing - has never existed in a single browser extension before.

---

## Credit

The idea of mapping Nostr identities to Bitcoin Silent Payment addresses was articulated by **Tim Bouma** (GitHub: trbouma, Nostr: @trbouma). His note on receiver culpability and donor entrapment in NSP (https://gist.github.com/trbouma/77648ebe1005b181b67d1c4b42c7f31d) is the intellectual foundation of this project: it identified both the power of the mapping (every npub is already a Bitcoin receiver) and its unresolved tension (consent, culpability, entrapment). Nostru began as an implementation of that idea. Its answer to the question of consent is a separate payment key that stays off until you turn it on; its answer to scan key exposure is a local program that does the scanning.

---

## Proposed standards

- [NIP-352](docs/nip-352.md) — *Bitcoin Silent Payment Address* — an addressable Nostr event (kind:30352) that publishes a BIP-352 Silent Payment address under your Nostr identity, without cryptographically binding the address to the Nostr key. You can change the address or take it off. This is the only payment address that Nostru shows on a profile. The other approach is NSP (PR [#2355](https://github.com/nostr-protocol/nips/pull/2355)), which computes an address from any npub; Nostru used it in its first versions and now only looks for money sent to those addresses.

---

## Architecture

```
Browser (Chrome MV3)
  sidepanel.html          <- React UI
      WalletScreen        <- NWC + Silent Payments
      ProfileView         <- shows the sp1 address published on the profile
  background.ts           <- service worker
      NIP-07 bridge       <- signs for web apps, asks per site, account, action
      Notification poller <- DMs, zaps, mentions
      SP handler          <- derives keys in-memory, calls native host
         |
         | Chrome Native Messaging (stdin/stdout, 4-byte LE length prefix)
         v
  host.py (local process, no network access to keys)
      identify            <- version + capability check
      scan                <- BIP-352 ECDH scan over index server tweaks
      sweep               <- BIP-341 P2TR transaction build + Schnorr sign
```

---

## Silent Payments - How to use

### Step 1 - Install the native host

The scanning and signing logic runs as a local Python script. It has zero external dependencies (pure Python 3.9+ stdlib).

```bash
git clone https://github.com/i2dor/nostru
cd nostru/tools/nostru-sp
python3 install.py --extension-id=<YOUR_EXTENSION_ID>
```

If you installed the helper with Nostru 0.1.0 or older, get the new code (`git pull`) and run the last command again: older versions could not search with the default server, and the network refused their sweep transactions.

Find your extension ID at `chrome://extensions` (enable Developer mode). The Wallet screen also shows it, with the whole command, once Silent Payments are on.

To verify the install:

```bash
python3 install.py --verify
```

To remove:

```bash
python3 install.py --uninstall
```

### Step 2 - Turn on Silent Payments

Unlock Nostru, open **Wallet**, then **Silent Payments**.

1. Press **Turn on Silent Payments**. If you already saved a payment key, press **I already have a payment key** and paste it.
2. In the box **Save your payment key first**, press **Show** or **Copy payment key** and keep the key where you keep your nsec.
3. Press **I saved it, show my address**.

To see the key again later, press **Payment key**. If you used other keys before, the button is called **Payment keys** and shows them all.

### Step 3 - Scan for payments

In **Wallet**, **Silent Payments**, choose the address under **Look for payments to**. **Birthday height** is the block where the search starts: leave it empty for an address that Nostru made here, since it knows the day and starts a day earlier. For any other address, fill it in (**Find it for me** guesses it from your oldest post). Leave **Tip height (opt)** empty to search up to the newest block; Nostru asks the Esplora endpoint for its number. Then choose a method:

| Method | Field | Button |
|---------|-------|--------|
| **SP index** (default) | SP index server | **Scan for payments** |
| **Esplora** | Esplora endpoint (max 20 blocks) | **Scan via Esplora** |
| **One transaction** | txid | **Check tx** |

A new payment shows after its first confirmation. To see it sooner, use **Check tx** with its transaction ID.

In all of them, the local host performs ECDH with your scan key. No private key information leaves your device. See [Scanning backends](#scanning-backends) for details.

### Step 4 - Sweep

Once UTXOs are found, enter a destination Bitcoin address and a fee rate (sat/vB), then click **Build sweep transaction**. The local host:

1. Derives the per-output spend scalar (`b_spend + t_k mod n`)
2. Computes the BIP-341 sighash for each input
3. Signs with BIP-340 Schnorr using a random aux value
4. Returns the raw serialized transaction

You then either:
- **Copy raw TX** - paste into any Bitcoin broadcast tool
- **Broadcast** - sends directly to mempool.space/api/tx

---

## Sharing your address

Send your `sp1...` address to the people who should pay you, or press **Put on my profile** so that anyone who opens your profile finds it. Other profiles show a Silent Payment address only if their owner published one.

Senders use any wallet that supports BIP-352; they do not need to know about Nostr at all.

---

## Testing with a burner account

The safest way to verify the full flow (receive, scan, sweep) without risking real funds or linking it to your main identity.

### What you need

- Nostru installed and the native host set up (see Step 1 above)
- A BIP-352-compatible sender wallet (for example Cake Wallet or Wasabi Wallet)
- A small amount of mainnet Bitcoin to send (1000-5000 sat is enough; stay above the dust limit)

Testnet is not recommended - the default index covers mainnet only.

### Step-by-step

**1. Make a burner account**

In Nostru, open the account menu, press **Add account** and make a new account. Do NOT post anything from it. Write down the block height right now - this is your birthday height.

**2. Turn on Silent Payments**

Do [Step 2](#step-2---turn-on-silent-payments) with the burner account, and save its payment key.

**3. Copy the address**

Press **Copy** next to the `sp1...` address. Do not put it on the profile.

**4. Send to the SP address**

From a BIP-352-compatible wallet, send to the `sp1...` address. Record:
- The sending transaction ID (txid)
- The block height it confirmed in

**5. Scan**

In the Wallet screen, set **Birthday height** to the block height from step 1 and **Tip height (opt)** to the current block. Click **Scan for payments** (uses the default SP index). If the index is unavailable, use **Check tx** with the txid, or **Scan via Esplora** — see [Scanning backends](#scanning-backends).

**6. Sweep**

Enter an address of your own wallet that starts with `bc1` and a fee rate, then click **Build sweep transaction**. Copy or broadcast the raw transaction.

### What a successful test proves

| Check | What it validates |
|-------|------------------|
| Nostru shows the sp1 address | The payment key was made, saved and turned into an address |
| Sender uses standard BIP-352 wallet | Nostru sp1 addresses are compatible with the broader ecosystem |
| Scan finds the UTXO | Native host ECDH, index server query, and key derivation all work end to end |
| Sweep broadcasts and confirms | BIP-341 P2TR signing and Schnorr signature are correct |

### Notes

- Keep the burner payment key until the money has been moved. Do not reuse the account.
- If scan finds nothing, check that the birthday height is at or before the confirmation block and the tip height after it, and that the native host is running (`python3 install.py --verify`). If the SP index is unavailable, use **Check tx** or **Scan via Esplora**.
- The index server sees your IP, the scan range and in which blocks a payment may be, but not your private key or which UTXO is yours.

---

## Scanning backends

Two methods find incoming Silent Payments in a range of blocks, and **Check tx** looks at one transaction, read from mempool.space. In all of them, the scan private key stays on your device.

| Backend | Protocol | Best for |
|---------|----------|---------|
| **SP index** | REST HTTP | Default; fast; requires a BIP-352 index server |
| **Esplora** | REST HTTP | No dedicated index; fetches raw blocks locally; max 20 blocks per run |

### SP index

The default is `https://silentpayments.dev/blindbit/mainnet`. Any server with the BlindBit oracle v1 API works, for example `https://bitview.space/blindbit/mainnet` or [your own](https://github.com/setavenger/blindbit-oracle). For each block the server returns the pre-computed `input_hash × A_sum` tweaks and a filter of the new outputs (BIP-158); the local host does the ECDH and asks for the outputs of a block only when the filter says that a payment may be there. Payments under 600 sats are left out. So is money that was already moved, unless you tick **Also show payments that you already moved**. The search then takes longer, and a block that may hold a payment is read whole from the block explorer (`https://mempool.space` by default).

**Privacy:** the index server sees your IP, the scan range (birthday to tip) and the blocks whose outputs you ask for, which hints that a payment to you is in them. It does not see your scan key or which output is yours.

### Esplora

Fetches raw transactions from a public or self-hosted Esplora API (`https://mempool.space` by default) and computes tweaks locally. No dedicated SP index required. Limited to 20 blocks per scan to stay within API rate limits.

---

## Relay configuration

Default relays are listed in `src/core/ndk/config.ts`. Each account has its own relays. You can add or remove them in Settings, or take over the list that the account already has on Nostr (NIP-65). Changes take effect immediately.

---

## Permissions

| Permission | Why |
|------------|-----|
| `storage` | Save accounts, relays, blocks, mutes, NWC URI |
| `sidePanel` | Open in the browser side panel |
| `nativeMessaging` | Connect to `nostru.sp` local host for Silent Payment scan/sweep |
| `notifications` | System notifications for mentions, zaps, DMs, reminders that you set on your notes, and posts that went out at the time you chose |
| `alarms` | Every 5 minutes: looks for notifications that the open connections missed, and opens those again |
| `scripting` | Put the sign-in code in web pages, only while **Sign in to websites with Nostru** is on. Read the description of a picture, or the moment of a video, that you pick with **Post on Nostr with Nostru**, and the words around those that you mark. Color highlights on a page when you ask for it. Look for the Nostr account of the page whose comments you open, for a video there, to read its moment or go to one, and for the words that you mark |
| `contextMenus` | The **Post on Nostr with Nostru** entry in the right-click menu. It gives no access to pages |
| `offscreen` | A page of Nostru that nobody sees: it sends the video of a post to its server, also after you closed the panel |
| `idle` | Lock Nostru when nobody uses the computer |
| `activeTab` | Read the description of the picture that you right-click, on that page only and only after the click |
| `https://*/*`, `http://*/*` (optional) | **Not there when you install Nostru.** Chrome asks you when you turn on **Sign in to websites with Nostru** or **Comments on web pages**, and the access goes back when both are off. For GitHub alone when you press **Update**, and for a single server that answers a zap or gives a picture only with it |

---

## Building from source

```bash
npm ci
npm run build        # production build -> dist/chrome-mv3/
npm run zip          # production build + zip -> dist/nostru-<version>-chrome.zip
npm run dev          # HMR dev mode
npm test             # vitest unit tests
```

---

## Security notes

- **nsec never goes over the network.** Each account is saved encrypted with its own password (NIP-49, `ncryptsec`). The unlocked key is held in `chrome.storage.session` (memory only, cleared when you lock Nostru or close the browser).
- **Websites are kept out until you let them in.** No page holds code from Nostru until you turn on **Settings**, **Web pages**, **Connected sites**, **Sign in to websites with Nostru**. After that, each site still asks you.
- **Nostru locks itself** after 15 minutes without use and when the computer's screen locks. Change the time in **Settings**, **Account and keys**, **Lock Nostru after**. A running payment scan may finish first.
- **The wallet link is saved encrypted** with a key made from your nsec, so it opens only while the account is unlocked.
- **The payment key is saved encrypted** (AES-GCM, with a key made from your nsec), so it opens only while the account is unlocked. On another computer the nsec does not bring it back: you need the `nostrupay1...` text that you saved.
- **scan_priv and spend_priv are derived on demand** and passed only to the native host via stdin. They are never written to disk, never logged, never included in any network request.
- **The native host is sandboxed.** Chrome Native Messaging limits the host to communicating only with extensions that list its name in `allowed_origins`. The host binary path and the allowed extension ID are set at install time.
- **The settings file holds no secrets.** **Export settings** saves your switches, relays, and blocked, muted, saved and pinned lists. Keys, passwords, the wallet link and the permissions of sites are never in it.
- **No secrets in this repository.** Setup docs use placeholders; tests use generated throwaway keys.
- **BIP-352 output unlinkability** means that even if the index server is compromised, it learns only that someone scanned a block range - not which outputs belong to you, because the ECDH step happens locally.

---

## How not to dox yourself

Silent Payments break on-chain analysis: two payments to the same address produce unrelated outputs on-chain. But an address on your profile is public. Everyone who finds it there knows they are paying *you*, and they can keep it for as long as they like.

These are the practical risks and what to do about each:

| Risk | What leaks | Mitigation |
|------|-----------|-----------|
| **Address on your profile** | It stands next to your name, picture and NIP-05 domain. | Press **Put on my profile** only if you want that. Otherwise send the address directly to the people who pay you. |
| **Older address from your npub** | Anyone can still compute it, so money sent there is tied to your npub. | Give people only the new address. |
| **Relay IP exposure** | Every relay logs your IP alongside your npub. Multiple operators can correlate you across sessions. | Route relay traffic through Tor or a VPN before connecting. |
| **SP index server** | The index server (default: silentpayments.dev) sees your IP, your scan range (birthday block to tip) and in which blocks a payment to you may be. It does not see your private key or which UTXOs are yours. | Self-host an index, or route requests through Tor. Set a custom server URL in the Wallet screen. |
| **Transaction broadcast and lookups** | **Broadcast**, **Check tx**, **Find it for me** and an empty **Birthday height** ask mempool.space, which sees your IP and the transaction or block that you ask about. | Use your own Bitcoin node, or copy the raw TX and submit it through Tor via a separate tool. |
| **Search** | The search relays, and the search server of Primal for names, see your IP and the words you search for, also the beginning of a name while you type. If you type an address such as `name@example.com`, the website of that address is asked too. A private key that lands in the search by mistake is not sent. | Use Tor or a VPN, or do not search for private things. |
| **NWC URI** | Your `nostrwalletconnect://` URI is a bearer credential. Anyone who gets it can drain your wallet up to the configured spend limit. | Never post it, screenshot it, or paste it in a shared document. Treat it with the same care as your nsec. |
| **Kind:0 metadata is permanent** | Name, picture, NIP-05, and bio are published to relays and permanently tied to your npub - and to the address, if you put one on your profile. | Audit your profile before you put the address on it. |

**Separation of identities**

The payment key is already separate from your Nostr key. For more privacy:

1. Do not put the address on your profile; send it only to the people who pay you.
2. For another group of people, make a second account that you never use for social notes, and turn on Silent Payments there. It gets its own payment key.
3. Do not sweep money from both to the same Bitcoin address, because that links them.

**What you cannot undo**

Relays and people can keep an address after you remove it from your profile, and the older address can always be computed from your npub. Money sent to either still reaches you, so keep every payment key that you have used.

---

## Contact

Nostr: [npub17ph4attxued865ehp9j6dtfhpzj9az55wvur8dzq6t4y633qveuqvn9wf7](https://njump.me/npub17ph4attxued865ehp9j6dtfhpzj9az55wvur8dzq6t4y633qveuqvn9wf7)
