# Chrome Web Store listing

What to put in each field of the Chrome Web Store form. The wording follows what the code does: check it again when a permission or a feature changes.

## Summary

Chrome takes it from `description` in `wxt.config.ts`:

```text
Nostr identity. Bitcoin Silent Payments. Separate keys.
```

## Description

```text
Nostru puts your Nostr account in Chrome's side panel. Read and write posts, send private messages and Lightning tips, and sign in to websites, while you stay in control of your secret key.

READ AND WRITE
• Home feed that follows people across the relays they use
• Threads, replies, reactions, reposts, quotes, profiles and search
• A Global feed that shows people close to your network, so you see less spam
• Feed filters: kinds of posts, hidden words and hashtags, and sensitive posts covered, hidden or shown
• I am lucky: a post, an article or a person at random, from the people around those you follow
• Articles, pictures and videos in tabs of their own
• Pictures in their own proportions, and on the whole screen with zoom
• Right-click a text, a link or a picture on any page to start a post with it
• Drafts, and posts that go out on the day and at the hour you choose
• Polls: ask, vote, and see the results of everyone or of your network
• Lives: watch, write in the chat and zap the host, or go live yourself for the people you follow, with no server in between
• Post pictures and videos without the place and time hidden in them, with copies on several servers
• Follow packs, and a feed of what your network liked most
• Encrypted private messages, groups and files
• Notes to yourself, encrypted too: labels, checklists, reminders and a search
• Mutes and bookmarks that only you can read, and a block list
• Notifications for answers, mentions, messages and zaps: a number on the icon and pop-ups, each with its own switch

YOUR KEY
• Create a new account or import your key. Each account has its own password.
• The key is saved encrypted, and Nostru locks itself when you are away.
• You can also keep the key on your phone, in a signer app such as Amber. It then never enters the browser, and you approve each signature on the phone. Silent Payments then work with the scan key of another wallet.

SIGN IN TO WEBSITES
• Off until you turn it on. Before that, websites cannot see Nostru.
• Nostru asks you for each website, account and type of action. A website never gets your key.

LIGHTNING
• Connect your own wallet with Nostr Wallet Connect to send zaps and see your balance.
• Invoices in posts and messages show their amount and can be paid from there or with a QR code

BITCOIN SILENT PAYMENTS (OPTIONAL)
• Off until you turn it on. You then get one address (sp1...) that you can give to anyone. Each payment to it lands in a different place on the blockchain.
• The address has its own payment key, separate from your account key. Only that key can spend the money, and nobody can recover it for you, so save it.
• Or paste the scan key of another wallet: Nostru finds its payments and cannot spend them.
• Make a new address when you want. The older ones keep working.
• Finding and moving payments needs a small Python program that you install yourself. It does the calculations on your own computer.

PRIVACY
• No ads, no analytics, no tracking.
• Your secret keys never leave your devices.
• Open source: https://github.com/i2dor/nostru

Everything except finding and moving Silent Payments works without any other program.
```

## Other fields

| Field | Value |
|-------|-------|
| Category | Social Networking |
| Language | English |
| Homepage URL | https://github.com/i2dor/nostru |
| Support URL | https://github.com/i2dor/nostru/issues |
| Privacy policy URL | https://github.com/i2dor/nostru/blob/main/docs/privacy-policy.md |

## Single purpose

```text
Nostru is a client for the Nostr social network in Chrome's side panel. It lets people use their own Nostr account: read, publish, exchange messages, sign in to websites with it, and pay or be paid by the people they meet there.
```

## Why each permission is needed

| Permission | Justification |
|------------|---------------|
| `storage` | Saves the user's encrypted keys, settings, relay list and mute and block lists on the device. |
| `sidePanel` | Shows the Nostru interface in the side panel, which is its main screen. |
| `notifications` | Tells the user about new mentions, private messages and zaps, and reminds of a note at the time the user chose. |
| `alarms` | Every few minutes, checks the connections over which notifications come, and looks for missed ones, wakes up for reminders on notes and for posts that go out at a chosen time, and locks the account after a time without activity. |
| `offscreen` | When the user posts a video, a page of Nostru out of sight sends it to the user's media server, so that the side panel can be closed meanwhile. It closes when the video is there. |
| `idle` | Notices that the user is away or that the screen is locked, so that Nostru can lock the account. |
| `scripting` | Adds the sign-in script (window.nostr) to web pages, only after the user turns on "Sign in to websites with Nostru". While it is off, no script stays in any page. When the user picks a picture with "Post on Nostr with Nostru", Nostru reads the description (alt text) of that one picture from the page, once. For a video it reads the moment it has reached, its title and the address of the post it is in, once. For marked words it reads the words around them, once. When the user presses "Show on the page", or turned on "Show highlights on the page", Nostru looks for public highlights of the user's network in the text of the open page and colors them; nothing of the page leaves the device. When the user opens the comments of a page, Nostru looks in that page for the Nostr address of its author; the profile is asked for only after a click. |
| `contextMenus` | Adds one entry, "Post on Nostr with Nostru", to the right-click menu on web pages. It puts the marked text, link, picture, video address or page address into a new post, which the user then sends or drops. The user can turn it off. |
| `nativeMessaging` | Talks to an optional helper program that the user installs. It finds and moves the user's Silent Payments on the user's own computer, so that payment keys are never sent over the network. |
| `activeTab` | After the user right-clicks a picture, a video or marked words and picks "Post on Nostr with Nostru", reads the description of that picture, the moment of that video or the words around, on that page only. |
| `https://*/* (optional)` | Not granted at install. Asked for when the user turns on sign-in on websites or comments on web pages, which work on the pages that the user visits, and given back when both are off. Nostru compares the address of the open page on the device with public comments and highlights. A single server is asked for by name when it does not answer a zap or give a picture without access. |
| `http://*/* (optional)` | Asked for together with sign-in, for websites that have no HTTPS, such as a local development server. |

Remote code: none. Every script is in the package.

## Notes for the reviewer

```text
No account is needed to test. Open the side panel, press "Get started", then "New account", and choose a password.

The feed, search and profiles work at once. To test sign-in on websites, turn on Settings, Web pages, Connected sites, "Sign in to websites with Nostru", then open any Nostr web client.

Live, "Go live" uses the camera, the microphone or a shared screen, in a tab, after a click and after Chrome's own question. The video goes over WebRTC straight to the viewers, who must be people that the user follows. To test it, use two accounts in two Chrome profiles, where the first follows the second.

The nativeMessaging permission is used only by Wallet, Silent Payments. Without the optional helper program, that screen shows how to install it, and everything else works.
```

## Pictures

Between one and five screenshots, 1280x800 or 640x400, from a test account: the feed, a profile, a permission question from a website, **Wallet** with **Silent Payments**, and the search. No keys, balances or real messages on the screen. The small tile of 440x280 is `docs/promo-tile.png`.
