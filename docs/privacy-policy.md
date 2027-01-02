# Privacy Policy

**Nostru** is a browser extension for Chrome. This policy says what it stores, whom it contacts, and what never leaves your device.

---

## What Nostru stores on your device

| Data | Where | When it goes away |
|------|-------|-------------------|
| Your Nostr private key (nsec) | `chrome.storage.local`, encrypted with your password (NIP-49). While the account is open, the unlocked key is in `chrome.storage.session`, which is memory only | The unlocked key when Nostru locks or the browser closes; the encrypted key when you remove the account |
| With a signer app on your phone: the key of the connection to that app, in place of your nsec | The same two places, encrypted with your password | When you remove the account |
| With a signer app: private messages that it opened for Nostru | `chrome.storage.session`, which is memory only | When Nostru locks or the browser closes |
| Your Silent Payments key, and the ones it replaced | `chrome.storage.local`, encrypted with a key made from your nsec | Not when you remove the account, only when you uninstall the extension, so that money sent to an old address can still be found |
| The scan key of another Silent Payments wallet, if you paste one. It finds payments and cannot spend them | `chrome.storage.local`, encrypted with a key made from your nsec, or from the connection key if you use a signer app | When you take the other wallet out, or remove the account |
| For each payment address made in Nostru, the day it was made, so that a search for payments can start there | `chrome.storage.local`, not encrypted | The same as the Silent Payments keys |
| Wallet link (Nostr Wallet Connect) | `chrome.storage.local`, encrypted with a key made from your nsec, or from the connection key if you use a signer app | When you disconnect the wallet or remove the account |
| Relays, settings, the languages that you read, the words that you hide in the feed, and lists of blocked, muted, saved and pinned items; which notifications you have not seen yet; the accounts close to yours in the network; what each website may do | `chrome.storage.local`, not encrypted | When you change them; the ones that belong to an account, like its relays and picture servers, also when you remove it |
| The first thirty posts of **Following** as you last saw them, with the names and pictures' addresses of who wrote them, so that the feed shows at once the next time | `chrome.storage.local`, encrypted with a key made from your nsec, or from the connection key if you use a signer app | When newer ones take their place, or you remove the account. After three days they are no longer shown |
| The text in the box for a new post | `chrome.storage.local`, encrypted with a key made from your nsec, or from the connection key if you use a signer app | When you post it or empty the box, or when you remove the account |
| What you began to write in **Help Nostru grow** and did not send | `chrome.storage.local`, encrypted with a key made from your nsec, or from the connection key if you use a signer app | When you send it or empty it, or when you remove the account |
| The newest version of your own public lists and of your profile, so that a relay that is behind cannot bring back an old one. Once a day Nostru sends your profile, follow list and relay list again, as you signed them, to the relays that you write to | `chrome.storage.local`, not encrypted, since they are public | When you remove the account |
| The addresses of the GIFs that you kept | `chrome.storage.local`, not encrypted | When you remove the GIF from the collection |
| The last 16 emojis that you used | `chrome.storage.local`, not encrypted | When you use others |
| Whose private messages are welcome: the people you follow, wrote to or accepted, and the conversations and groups you pinned or hid | `chrome.storage.local`, encrypted with a key made from your nsec, or from the connection key if you use a signer app | When you remove the account |
| Up to where you read each conversation, which ones you archived, after what time your messages in them disappear, the order you chose, and the numbers of the messages that you deleted, so that they stay away when a relay gives them back | `chrome.storage.local`, encrypted in the same way | When you remove the account |
| The links to your private groups that you copied, and whom you said no to | `chrome.storage.local`, encrypted in the same way. A link holds your public key and a random word, not the group or who is in it. What stands after the # of an address stays in the browser of whoever opens it, so nostru.net does not get it | A link when you turn it off, or some weeks after it ended; the rest when you remove the account |
| What all your computers said about those lists, when you turned on **Same messages on all your computers** | `chrome.storage.local`, encrypted in the same way. Whether it is on, and which copies were sent, is not encrypted | When you remove the account |
| Drafts that you saved, with their pictures and videos | The text in `chrome.storage.local`, encrypted with a key made from your nsec, or from the connection key if you use a signer app. The pictures in a database of the browser (IndexedDB), each encrypted with a key that is kept in the draft | When you post or delete the draft, or remove the account |
| Which drafts are on your relays too, when you turned on **Same drafts on all your computers**: their numbers, when they were sent, and a fingerprint of each to see what changed | `chrome.storage.local`, not encrypted | When you remove the account |
| Posts whose video is on its way to its server, with what lets the video onto it | `chrome.storage.local`, not encrypted, so that the post can go out also after you closed Nostru. The post is public once it is out | When the post is out, when you press **Stop**, or when you remove the account |
| Articles that you are writing | `chrome.storage.local`, encrypted in the same way, with the pictures in them kept like those of drafts. The pictures go to your picture servers when you press **Publish** | When you publish or discard the article, or remove the account |
| Posts that go out at a time you chose, signed and ready | `chrome.storage.local`, not encrypted, since Nostru sends them also while the account is locked | When they go out, when you delete them or change them back into drafts, or when you remove the account |
| A copy of your notes to yourself, since relays may drop old messages | `chrome.storage.local`, encrypted with a key made from your nsec, or from the connection key if you use a signer app | A note when you delete it; all of them when you remove the account |
| The times of the reminders on those notes, without the notes | `chrome.storage.local`, not encrypted | When a reminder is done, or when you remove the account |
| How much of Nostru you chose to see, what you keep in the menu, and on how many days you used Nostru at that level, so that it can offer you the next one | `chrome.storage.local`, not encrypted. Nobody else learns it | When you choose another level, which starts the count again |
| What you announced of your own live: its title, its relays and when it began | `chrome.storage.local`, not encrypted, since it is public | When you end the live or remove the account |
| What you pick on a web page with **Post on Nostr with Nostru**: the marked words with those around them, the link with its title, the picture with its description, or the address of the video and the moment it has reached, the address of the picture that the page shows for a link or a video, and the address and title of the page | `chrome.storage.session`, which is memory only, then the text box of a new post | When the text box takes it, or after ten minutes |
| With **Comments on web pages** on: public comments that people made on web pages, and words that they highlighted there. The address of the page you are on is compared with them on your device and is not kept. While the comments of a page are on the screen, the words that you mark on it are shown there too; they go out only when you press **Highlight**. Which comments you were told about, on pages where you wrote too | `chrome.storage.session`, which is memory only; the last one in `chrome.storage.local`, not encrypted | When you turn it off, remove the account or close the browser; the last one when you remove the account |

Uninstalling the extension deletes all of it. **Export settings** saves a file only when you ask. It holds no keys, passwords, wallet link, website permissions, notes or names of people you write to. **Save all notes in a file** writes your notes to yourself as plain text, also only when you ask.

---

## What Nostru never does

- **It never sends your private keys over the network.** To scan for or move Silent Payments, it passes the payment keys, or the scan key of your other wallet, to the helper program on your own computer, through Chrome Native Messaging.
- **It never turns on your camera, your microphone or the view of your screen by itself.** That takes a click of yours on **Go live**, and Chrome asks you too. The picture and the sound go only to the people who watch your live, encrypted, and Nostru does not record them. The microphone alone also goes on when you press **Record your voice** in a private conversation or in your notes, until you stop. The recording is encrypted on your device and goes out only when you send the message, like any other file. In a new post or an answer the same button records a voice for everyone: it stays on your device until you press **Post** or **Reply**, and then anyone can listen to it.
- **No telemetry, analytics or tracking.** There are no analytics scripts, beacons or crash reports.
- **No advertising**, and no data is sold or given to advertisers.

Nostru uses your data only for the features described on this page. Its use of the data complies with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements.

---

## Whom Nostru contacts

Every service that Nostru contacts sees your IP address. Beyond that:

| Service | What it learns | When |
|---------|----------------|------|
| **Nostr relays** that you chose, and relays named by the people you read or write to, by the link of a quoted post that your relays do not have (at most two; for a link in a private message only when you press **Look elsewhere**), by a poll when you vote in it or press **Show results**, or by a live when you press **Watch**, write in its chat, or ask its relays with the link under the chat | Your public key, what you publish, your votes in polls and what you write in the chat of a live included, which are public, and what you ask for. Private messages are encrypted. So are the lists of people you mute and of posts you save: relays see only that you have such lists and when they change. What was added to them in the open, by older versions or other apps, stays open until you press **Make them private**. With the new kind (NIP-17), relays see that someone got a message, but not who wrote it. A message to a group goes out once for each person in it, and everyone in the group sees who else is there. When you press **Publish the list** or **Check them** in **Messages**, each of those relays gets an empty message for your public key, sent under a key made for that one time, to see whether it takes messages for you. With the old kind (NIP-04), they see who writes to whom, and when | While Nostru is open. In the background for as long as Chrome is open, to hear about notifications at once: Nostru stays connected to up to eight of your relays and up to five for private messages, so they see when your browser is open. This ends when you turn off both switches in **Settings**, **Notifications**; then Nostru only looks every few minutes. With **Comments on web pages** on, also for the new comments and highlights on all pages; the relays are not told which page you are on, unless you open its comments, press **Look for older comments**, or look at the author of the page. Nostru signs in, with your key, only at relays that you chose |
| **Everyone**, through your relays, when you press **Put on my profile** in **Ways to pay you**, or **Publish the bookmark** under a web page or in **Saved** | The address where you can be paid, or the address of the page with your title, words and topics. Your relays are never asked about the one page that is open, only for all your bookmarks | Only when you press it |
| **The account of Nostru** (nostru@nostru.net), when you write to it from **Help Nostru grow** | What you wrote, and your public key, as with any private message. With a problem also the versions of Nostru and Chrome and the name of your system, which you see there and can leave out | Only when you press **Send** |
| **Your relays**, for your drafts | Your drafts and articles, encrypted so that only your account can open them, without their pictures. A relay, and everyone who asks a relay for them by your public key, can see that you have drafts, of which kind, how long, and when you change them, but not what they say. It is asked to drop a draft after 90 days without a change | Only when you turn on **Same drafts on all your computers** in **Drafts**. After you turn it off, **Delete them there** asks the relays to delete the copies |
| **Your relays**, for your lists about private messages | Up to where you read each conversation, which ones you pinned, archived or hid, how long your messages stay, the numbers of deleted messages, whom you let in, and your links to groups: encrypted so that only your account can open them. A relay, and everyone who asks a relay for it by your public key, can see that there are two such copies, one for the lists and one for deleted messages, how long they are, and when they change. Nostru waits between one and a half and two and a half minutes after a change, ten at most while you go on, so that the time says less. What you did just before you closed it goes out when you open it again. Relays are asked to drop a copy after a year without a change | Only when you turn on **Same messages on all your computers** in **Messages**. After you turn it off, **Delete them there** asks the relays to delete the copies |
| **GitHub** | That someone downloads the archive of a new version. That there is one, Nostru learns from the relays | Only when you press **Update** and choose the folder |
| **purplepag.es**, a relay that keeps the public relay lists of most accounts | Your public key and those of people you read or write to | When Nostru looks for the relays that someone uses |
| **Search relays** (search.nos.today, relay.ditto.pub), and for the names of people also the search server of Primal (cache2.primal.net) | The words you search for; for the names of people, also what you typed so far, whenever you pause. A private key that you paste there by mistake is not sent. If you search only among **People you follow** or **Your network**, also the public keys of these people | When you type or search in **Search**, or look for somebody on all of Nostr in a new message |
| **The website of an address** such as name@example.com | That someone asked who has this name | When you type such an address in **Search** |
| **Feed services** that you open in **Search**, **Feeds** | That someone asked for the feed. The request is signed with a key made for that one question, so it does not show who you are. A feed made for one person needs your public key; Nostru asks you before it sends it, and relays can then see the request | When you open such a feed |
| **nostru.net**, the name service of Nostru | The name you type; if you claim or release it, also your public key, with a signature that proves the key is yours. The name and the public key are then public. The server also keeps the time of the claim, and whether it came from Nostru or from the website, to know who gets the badges of the first users; it shows neither to anyone | Only when you use **Claim a free name@nostru.net** on your profile |
| **Picture servers** that you chose, or at first blossom.primal.net and blossom.band | The pictures, videos and recordings of your voice that you post, with your public key. When none of these servers takes a recording, it goes to nostr.download and blossom.ditto.pub, or to blossom.yakihonne.com and blossom.data.haus when you chose those already; Nostru names them before you post. To delete a post does not delete its files from these servers. Before that, Nostru takes the place, the time and the camera out of the file. Everyone can see them. A video goes to one server, and Nostru asks the others to copy it from there | When you press **Post** or **Reply** with a picture, a video, a GIF or your voice, publish an article with pictures, or choose a time for such a post. A post with a video is sent also after you closed Nostru, until the video is there |
| **File servers, for files in private messages**: one that you added yourself, or nostr.download and blossom.ditto.pub; if they refuse, blossom.yakihonne.com and blossom.data.haus | An encrypted file, its size and when it came. Nostru encrypts it on your device and sends it under a key made for that one file, so the server does not learn whose it is. If every server refuses and some want to know the sender, Nostru asks those again under your public key. What opens the file travels only inside the message | When you send a message with a file |
| **Servers of pictures and videos** in posts, profiles, private messages and your GIF collection; for a link to a YouTube video, the picture server of YouTube | Which file was opened | When such a file is on the screen. Nostru tells them by how the address ends; any other link in a post is opened only by your click. What a person you do not know sent in a private message waits for a click |
| **Servers of live video**, which the person who is live chose | Which live you watch, and for how long | When you press **Watch** or **Watch the recording** |
| **The other side of a live without a server**: the person who is live, or whoever watches you | Your IP address, and that you watch or are live. The host also learns which account watches. The two find each other through the relays of the live, with encrypted messages under keys made for that one live, so the relays do not learn who watches | When you press **Watch** on such a live, or when somebody that you follow watches yours |
| **stun.cloudflare.com** | Your IP address and nothing else: it tells your computer how it is seen from outside, so that the two sides of such a live can reach each other | At the same moments |
| **Domains of Nostr addresses** (name@domain) | Which name is checked | When a post or profile with such an address is on the screen |
| **The website that you have open** | That someone asks which Nostr account the site has (`/.well-known/nostr.json`). The request holds no cookies and nothing about you | When you press **Look for the author on Nostr** and the page itself names nobody |
| **Lightning address servers** | The amount and the zap request, which holds your public key, your comment, the post, and up to eight relays, yours and the other person's, for the receipt. In a private zap, a key made for that one zap stands in place of your public key, your own relays are left out, and your name and comment are encrypted for the other person. While the invoice is on the screen, Nostru asks again whether it was paid | When you send a zap |
| **The person who gets your private zap** | Your public key and your comment. Everyone else sees only the amount, the time and what it was for | When you choose **Only them** |
| **The Lightning address server of someone who gets zaps** | That someone asks for its public key, with which it signs receipts, and nothing about you | When you open **Notifications** (for your own address), the **Zaps** of a profile, or take part in a live |
| **The relay of your wallet** | Encrypted payment requests | When you use the connected wallet |
| **Relays for the signer app** (relay.nsec.app, relay.primal.net, relay.damus.io, or those of your app) | Encrypted requests to sign. The connection stays open, so that the phone answers sooner | While Nostru is open with an account whose key is in a signer app, and when you connect one |
| **Silent Payments index server** (silentpayments.dev, or the one you set) | The range of blocks that you scan and the blocks where a payment to you may be, never a key | When you scan, through the helper program |
| **Google**, through the translator of Chrome | That your Chrome downloads a language, never what you translate: that happens on your computer | When you press **Translate from** under the first post, article or message in that language |
| **mempool.space** (or the explorer you set) | The transaction or block that you ask about; the signed transaction when you press **Broadcast** | When you scan, look up or send a Silent Payment |

What you publish on Nostr is public, and relays may keep it even after you ask them to delete it. Your status is public too: apps stop showing it at its end, but a relay can keep it. To show the status of the people you follow under their names, Nostru asks your relays for all of them at once; **Settings**, **Appearance**, **Status under names** turns that off. When you delete a conversation, the request that goes to your relays is public too: it names the encrypted envelopes, not who wrote to you or what. A private message that disappears after a time says so on its encrypted envelope, somewhat later than the real time, so relays see about when it goes away. Relays and apps of others may keep it all the same. Your posts, comments and articles also say that they were written in Nostru, until you turn off **Say that they come from Nostru** in **Settings**, **Feed, filters, translation**. Private messages never say it. Deleting a post does not delete its pictures and videos from their servers.

---

## The helper program for Silent Payments

Scanning for payments and moving them is done by a small Python program, `nostru-sp`, that you install yourself. Nostru starts it only when you use one of these features. It gets the keys it needs through a private channel of the operating system, does the calculations on your computer, and does not write the keys to disk. It contacts only the index server and the explorer named above.

---

## Access to websites

Nostru has no access to websites when you install it. Relays, pictures and most servers answer without it. Chrome asks you, and you can say no, when:

- you turn on **Sign in to websites with Nostru** or **Comments on web pages**. These need access to the pages that you open. When both are off, Nostru gives the access back
- you press **Allow GitHub** in the update page, for GitHub alone
- one server does not answer a zap or give a picture without it, and you press **Allow** with its name

When you right-click a page and choose **Post on Nostr with Nostru**, Chrome lets Nostru read that page alone, after that click. You see and take back any access at `chrome://extensions`, **Details** on the Nostru card, **Site access**.

---

## Signing in to websites

Websites cannot see Nostru until you turn on **Settings**, **Web pages**, **Connected sites**, **Sign in to websites with Nostru**. After that, Nostru gives the pages you open a `window.nostr` object, with which they can ask for your public key, a signature, or the encryption of a message. Nostru asks you for each website, account and type of action, and you can take a permission back in **Connected sites**. A website never gets your private key.

---

## Children's privacy

Nostru is not directed at children under 13 and does not knowingly collect any information from children.

---

## Changes to this policy

Every version of this policy can be seen in the history of this file at https://github.com/i2dor/nostru.

---

## Contact

Questions about this policy: open an issue at https://github.com/i2dor/nostru/issues or contact via Nostr at npub17ph4attxued865ehp9j6dtfhpzj9az55wvur8dzq6t4y633qveuqvn9wf7
