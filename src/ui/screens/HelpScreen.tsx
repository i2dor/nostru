import { useState } from 'react';
import { openWelcome } from '../../core/openPages';
import { versionLabel } from '../../core/build';
import { IconBook, IconBolt, IconScan, IconShield, IconKey, IconGitFork } from '@tabler/icons-react';

type Section = 'start' | 'sp' | 'identity' | 'scan' | 'nwc' | 'contribute';

const SECTIONS: { id: Section; icon: typeof IconBook; label: string }[] = [
  { id: 'start',      icon: IconBook,     label: 'Getting started' },
  { id: 'sp',         icon: IconKey,      label: 'Silent Payments' },
  { id: 'identity',   icon: IconShield,   label: 'Payment key' },
  { id: 'scan',       icon: IconScan,     label: 'Scanning' },
  { id: 'nwc',        icon: IconBolt,     label: 'NWC wallet' },
  { id: 'contribute', icon: IconGitFork,  label: 'Contribute' },
];

function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 mt-5 mb-2 first:mt-0">{children}</h2>;
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed mb-3">{children}</p>;
}

function Li({ children }: { children: React.ReactNode }) {
  return <li className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">{children}</li>;
}

function Code({ children }: { children: React.ReactNode }) {
  return <code className="font-mono text-[10px] bg-zinc-100 dark:bg-zinc-800 px-1 rounded">{children}</code>;
}

function NavLink({ label, onNavigate, target }: { label: string; onNavigate: (s: Section) => void; target: Section }) {
  return (
    <button
      type="button"
      onClick={() => onNavigate(target)}
      className="text-accent hover:underline font-medium"
    >
      {label}
    </button>
  );
}

interface SectionProps { onNavigate: (s: Section) => void }

function StartSection({ onNavigate }: SectionProps) {
  return (
    <>
      <H2>What is Nostru?</H2>
      <P>
        Nostru is a Chrome extension that combines a Nostr social client with a Bitcoin
        Silent Payment receiver. Your Nostr key is your identity. Payments use a key of their
        own and are off until you turn them on.
      </P>

      <H2>First steps</H2>
      <ol className="list-decimal list-inside space-y-2 mb-3">
        <Li><strong>Add your account</strong> - make a new one or import your nsec. Nostru saves the key encrypted with your password.</Li>
        <Li><strong>Save your nsec</strong> - keep it somewhere safe outside the browser. If you lose it and the password, nobody can bring the account back.</Li>
        <Li><strong>Follow a few people</strong> - your feed shows what they post. An empty feed has a button, <strong>Find people to follow</strong>.</Li>
        <Li><strong>Connect a wallet (optional)</strong> - paste a NWC URI in the Wallet screen to enable one-click Lightning zaps.</Li>
        <Li><strong>Install the helper program (optional)</strong> - needed only to find and move Silent Payments. See the Scanning section.</Li>
      </ol>

      <H2>How much you see</H2>
      <P>
        Nostru has three levels. <strong>Simple</strong> shows the feed, notifications, messages and search. <strong>Standard</strong> adds lives, notes
        to yourself, the wallet, articles, filters, polls and posts for later. <strong>Nostr genius</strong> puts everything in sight. A new
        installation starts simple, and after some days of use a card above the feed offers the next level once or twice. Nostru counts those days
        on your computer only.
      </P>
      <P>
        A level changes what stands in sight, not what works. What is not in the menu is under <strong>More</strong>: the pin next to a name keeps it in the
        menu. <strong>Search</strong> finds functions too: type poll, relays or theme. Change the level in <strong>Settings</strong>,{' '}
        <strong>How much you see</strong>.
      </P>

      <H2>Relays</H2>
      <P>
        Relays are the servers that keep the posts. Each account has its own, in <strong>Settings</strong>, <strong>Relays and servers</strong>. <strong>R</strong> is for reading there and <strong>W</strong> for writing: with <strong>W</strong> off, Nostru sends no posts to that relay, only deletions and your relay list.
        An account that you used in another app often has a public list of relays. Nostru offers it when you open the account,
        and <strong>Use my list from Nostr</strong> in the same place looks for it again.
      </P>

      <H2>Signing in to websites</H2>
      <P>
        Off at first, so that websites cannot see Nostru. To sign in to a site with your Nostr account, go to{' '}
        <strong>Settings</strong>, <strong>Web pages</strong>, <strong>Connected sites</strong> and turn on <strong>Sign in to websites with Nostru</strong>. Chrome then asks whether Nostru may read and change data on websites: until now it had no access to any.
        Then reload the page. You can let Nostru remember your answer for each kind of action. For your profile, your lists, deletions,
        signing in elsewhere and files on a server it asks every time, and also when a page is not secure (http) or a post carries a date that is still to come.
        A site may read your private messages for an hour at most, until Nostru locks. Then it asks again. After two noes in a row it asks nothing more for that site for five minutes.
      </P>

      <H2>Keep your key on your phone</H2>
      <P>
        The safest way to use Nostru: the key stays in a signer app, such as Amber for Android, and never enters the browser.
        For a new account, choose <strong>Use a signer app</strong> where you add one. For an account that is already in Nostru, open it and go to{' '}
        <strong>Settings</strong>, <strong>Account and keys</strong>, <strong>Move this key to your phone</strong>. Then approve on the phone what you sign: a bubble in Nostru says when the phone waits for you, and for what.
        For Silent Payments, use the address of another wallet with its scan key: see <strong>Payment key</strong>.
      </P>
      <P>
        Private messages work too: in <strong>Messages</strong>, press <strong>Open my messages</strong>. The phone opens each message for Nostru,
        so let the signer app remember your answer, or it asks every time. In Amber, the choice <strong>Approve basic actions</strong> does that.
      </P>
      <P>
        What you allowed for good, the app signs at once, also likes and posts. If that takes a moment, a bubble says <strong>Signed by your signer app</strong>. To be asked
        again, in Amber open <strong>Applications</strong>, Nostru, and press <strong>Remove all permissions</strong>.
      </P>
      <P>
        If you connect the app anew, or bring your key back into Nostru, use the password that the account has now. With another one, your drafts,
        the copy of your notes and your wallet link cannot be opened any more.
      </P>
      <P>
        A key that you once typed into a browser stays as exposed as it was. For the full benefit, make a new key in the signer app.
      </P>

      <H2>Writing a post</H2>
      <P>
        The round button with the feather opens the box for a new post on nearly every screen: next to the posts when the window has room, otherwise over them. With the menu at
        the side, it stands in the menu, as <strong>New post</strong>. A click next to the box, or the cross, puts it aside with everything in it, so that you can look something
        up; the feather then has a yellow dot, and brings it back. A red dot means that a post did not go out at its hour.
      </P>

      <H2>Profiles</H2>
      <P>
        The <strong>QR</strong> button on a profile shows codes to scan: one opens the profile in another Nostr app, one pays its Lightning address, and one its
        Silent Payments address, where the owner published them. A click on the npub or on an address copies it whole. The button with three dots has the
        link for people without Nostr, the nprofile, <strong>Mute</strong> and <strong>Block</strong>.
      </P>

      <H2>Your status</H2>
      <P>
        On your own profile, press <strong>Set a status</strong>: one line for everyone, such as what you are doing, reading or listening to, with a link if you like. Choose how
        long it stays. The pencil changes it, and <strong>Take it away</strong> removes it. Many Nostr apps show it next to your name.
      </P>
      <P>
        Nostru shows the status of the people you follow under their names in posts; one without an end stands there for a week. <strong>Settings</strong>, <strong>Appearance</strong>, <strong>Status under names</strong>{' '}
        turns that off. On a profile you see the status of anyone. A status is public, so do not write there where you are or how long your home is empty.
      </P>

      <H2>Ways to pay you</H2>
      <P>
        On your own profile, press <strong>Ways to pay you</strong>, and put there where people can pay you: a Lightning address, Silent Payments, Bitcoin, Monero, PayPal and
        others. They stand on your profile for everyone, with a QR code, also in other Nostr apps that show them. Nostru checks each address before it goes out, and
        refuses secret keys. A <strong>Bitcoin name</strong> is a Bitcoin address that reads like an email (BIP-353), which some wallets give you; the wallet of the payer finds the real one behind it. Who sees an ordinary Bitcoin address sees all its payments; a Silent Payments address does not show them.
      </P>

      <H2>Which app a post comes from</H2>
      <P>
        Open a post and look at its date: <strong>via</strong> and a name tell you the app, when that app says it. Your own posts, comments and articles say{' '}
        <strong>via Nostru</strong>. To stop that, turn off <strong>Say that they come from Nostru</strong> in <strong>Settings</strong>, <strong>Feed, filters, translation</strong>.
        What you posted before keeps what it says.
      </P>

      <H2>Answers to a post</H2>
      <P>
        The speech bubble under a post opens it, with its answers and the box for your own. The number next to it counts the answers that your
        relays know, also those to answers. People whom you blocked or muted are left out of both.
        The bubble, the arrows, the heart and the lightning keep their color on posts that you answered, reposted, liked or zapped.
      </P>

      <H2>Repost, quote or send a post</H2>
      <P>
        The button with the two arrows under a post offers both. <strong>Repost</strong> passes the post on as it is. <strong>Quote</strong>{' '}
        opens a new note with the post under it, for your own words; its author hears about it.
      </P>
      <P>
        To show a post to one person only, open its <strong>...</strong> menu and press <strong>Send in a private message</strong>.
      </P>

      <H2>Posting pictures and videos</H2>
      <P>
        Press the picture button under a note or a reply, or paste or drop a file into the text. Nostru takes the place, the time and
        the camera out of the file, and makes very large pictures smaller. Nothing leaves your device until you press <strong>Post</strong>.
      </P>
      <P>
        The picture then goes to all your picture servers, which you choose in <strong>Settings</strong>, <strong>Relays and servers</strong>.
        When one of them goes away, the others still have it. Everyone can see it there, and deleting the post does not delete the picture.
      </P>
      <P>
        A video can be MP4, MOV or WebM, up to 100 MB. It goes up once, to the first server that takes it, and that one gives copies to the others. A bar
        shows how far it is, and <strong>Stop</strong> ends it without a post. You can close Nostru meanwhile: the post goes out by itself once the video is there. Until then, and if no server
        takes it, it stays under <strong>Drafts</strong>. A post that waits for its video or for its hour lies on this computer without encryption until it is out. With a video in an answer or a comment, keep Nostru open. Not every server takes large videos;
        Nostru names the ones that refused. To make one smaller on a Mac, open it in QuickTime Player and choose File, Export As, 720p.
      </P>

      <H2>Posting from any page</H2>
      <P>
        Mark some words on a web page, or point at a link or a picture, then right-click and choose{' '}
        <strong>Post on Nostr with Nostru</strong>. It goes into a new note, with the address of the page. A picture
        brings its description along, if the page has one; you can change it, and choose with{' '}
        <strong>Show the description in the post too</strong> whether everyone reads it or only people who cannot see the picture. To leave the address
        out, untick <strong>Name the source</strong>. Add your own words and press <strong>Post</strong>; until then nothing is sent. To take the entry out of the menu, turn off{' '}
        <strong>Post with a right click</strong> in <strong>Settings</strong>, <strong>Web pages</strong>.
      </P>
      <P>
        A video goes into the note as a link; Nostru does not copy it. For YouTube, <strong>Start at</strong> makes the link begin
        where you were. YouTube shows a menu of its own first: right-click a second time in the same place for the one with Nostru.
        For other videos and for links, <strong>Add its picture</strong> puts the picture that the page shows into the note. It goes to your picture servers when you post.
      </P>

      <H2>Comments on web pages</H2>
      <P>
        Open the side panel next to a web page. Above the feed press <strong>Comment on the open web page</strong>, or find it under{' '}
        <strong>More</strong>. The first time, press <strong>Turn it on</strong> and let Chrome give Nostru access to websites; to turn it
        off again, go to <strong>Settings</strong>, <strong>Web pages</strong>. There you read the comments, answer, or write one yourself.
        Comments made in other Nostr apps are there too. When someone from your network commented on the page you are on, the N on the Nostru icon gets a green edge. Rest the mouse on it to read how many comments there are.
      </P>
      <P>
        From anywhere, and also when you use Nostru in a tab: right-click the Nostru icon, or an empty place of the page, and choose{' '}
        <strong>Comment on this page</strong>. The side panel opens next to it.
      </P>
      <P>
        Comments of your network come first. While nobody from it wrote about a page, you see those of everyone;{' '}
        <strong>Show only your network</strong> hides them.
      </P>
      <P>
        Nostru gets the new comments on all pages every few minutes and compares the addresses on your device, so relays are not
        told which pages you open. When you open the comments of a page, Nostru asks for their likes and answers, and{' '}
        <strong>Look for older comments</strong> asks for that page. From these two a relay can tell which page it is.
        Your own comment is public, with the address of the page.
      </P>
      <P>
        <strong>Web talk</strong>, in the menu and under the comments, lists the pages with the newest words. Press one to open it with its comments.{' '}
        <strong>Newest</strong>, on top of the list, changes to <strong>Most comments</strong> when you press it.{' '}
        <strong>Where you wrote</strong> keeps yours, with how many came after you. When someone else writes on such a page, you find it in your notifications.
      </P>
      <P>
        When the page has a video, <strong>Add the moment of the video</strong> under the box writes the minute it has reached, such as 12:34. In the comments
        of that page, press a moment to go there in the video.
      </P>
      <P>
        Tick <strong>Share as a note too</strong> to send the same words and the address of the page to the people who follow you.
        They can read it in any Nostr app.
      </P>
      <P>
        Above the comments, <strong>This page has a Nostr account. See who it is</strong> shows the author, with a button to follow. Read the
        line under the name: a page can name anyone, so an account is surest when its profile names the site too. When the page says nothing,{' '}
        <strong>Look for the author on Nostr</strong> asks the website which account it has.
      </P>
      <P>
        To highlight words on a page, mark them while its comments are open: they come above the box by themselves. Press <strong>Highlight</strong>, with
        something about them or without. Or right-click the marked words anywhere, choose <strong>Post on Nostr with Nostru</strong> and tick{' '}
        <strong>Highlight it</strong>. You can say something about them, or just press <strong>Post</strong>. What your network
        highlighted on a page is listed with its comments (your network is the people you follow, and those close to them); <strong>Show on the page</strong> colors it there and scrolls to it.
        To have it colored at once on every page, turn on <strong>Show highlights on the page</strong> in <strong>Settings</strong>, <strong>Web pages</strong>.
        A site could then find out that its text was colored.
      </P>

      <H2>Drafts, and posting later</H2>
      <P>
        What you begin and do not post is still in the box when you open it again. To begin one more, press <strong>Start another</strong> at the
        top of the box: the first one goes to your drafts. The plus has <strong>Save as a draft</strong> too. A draft keeps what you wrote, with its pictures, under <strong>Drafts</strong>, at the top of the
        box. You can have as many drafts as you like. They stay on this computer, encrypted.
      </P>
      <P>
        To have them on your other computers too, turn on <strong>Same drafts on all your computers</strong> under <strong>Drafts</strong>, on each of them.
        Encrypted copies of your drafts and articles then go to your relays. Pictures stay on the computer where you added them, and so does a post that waits for its hour.
        If you changed the same draft in two places, you get both versions. Relays can see that you have drafts and when you change them, not what they say.
        With your key on a phone, the app there may ask you for each draft.
      </P>
      <P>
        <strong>Post it later</strong>, under the same plus, sends the post on the day and at the hour that you choose. Nostru signs it at once, so it goes out with the account
        locked too, but Chrome has to be running. If Chrome was closed, the post goes out at the next start; after more than a day Nostru asks you
        first. Until then you can change the time, edit the post, post it at once or delete it under <strong>Drafts</strong>.
      </P>

      <H2>Articles</H2>
      <P>
        Under the title of an article you can comment, repost, quote, like and zap it. The comments stand below the text, also those that were
        written to an older version.
      </P>
      <P>
        <strong>Write an article</strong> is under <strong>More</strong>, in <strong>Reads</strong>, in <strong>Drafts</strong> and under the plus of a new post.
        Mark words and press a button to make them bold, a heading, a list or a link. What you get is Markdown, so you can type its signs too.{' '}
        <strong>Preview</strong> shows how others see it. Pictures stay on this computer, encrypted, until you press <strong>Publish</strong>.
      </P>
      <P>
        Nostru saves the article on this computer while you write, encrypted. You find it under <strong>Drafts</strong>. After it is out, open it to{' '}
        <strong>Edit</strong> or <strong>Delete</strong> it, or to <strong>Write a post about it</strong> for the people who follow you.
      </P>
      <P>
        Notes to yourself have formatting too: press the <strong>Aa</strong> sign next to the box. Short posts have none, because other Nostr apps would show the signs.
      </P>

      <H2>Voice posts</H2>
      <P>
        In a new post, or in the box for an answer, press the microphone. You have a minute; the recording waits under your words, and you can listen to it
        or take it out. With words, it is an ordinary post with your voice under it. Without words, it is a voice post, which not every app shows yet.
        Write what you say in the line next to it, for people who cannot listen.
      </P>
      <P>
        Everyone can listen to it, and a voice says more about you than a text. Many picture servers take no recordings; then Nostru asks nostr.download and
        blossom.ditto.pub, or another public server when you use one of these already; the line under the recording names them. Deleting the post does not
        delete the recording from its server. A voice in the feed is loaded only when you press <strong>Play</strong>.
      </P>

      <H2>Polls</H2>
      <P>
        In a new post, press the plus and <strong>Make it a poll</strong>: the text is the question, and you add up to ten answers. Choose how long it stays
        open and whether people may pick several answers. A poll cannot be changed after it is posted, only deleted.
      </P>
      <P>
        To vote, pick an answer and press <strong>Vote</strong>. Until the poll ends, <strong>Change your vote</strong> replaces it. Votes are public
        on Nostr: everyone can see who voted for what. <strong>Show results</strong> asks the relays that the maker of the poll chose, so they see your
        internet address. Anyone can make many accounts and vote with them, so look at <strong>Your network</strong> too: it counts only the people
        around those you follow.
      </P>

      <H2>Feeds</H2>
      <P>
        Each tab stays as you left it. Press the open one again for the newest posts.{' '}
        <strong>Following</strong> shows the people you follow, <strong>Global</strong> also the people close to them.{' '}
        <strong>Reads</strong> has only articles and <strong>Media</strong> only pictures and videos, from the same people.
      </P>
      <P>
        The funnel above the feed opens the filters: whether <strong>Global</strong> shows your network or everyone, which kinds of posts <strong>Following</strong> and <strong>Global</strong> show,
        words and hashtags that hide a post, and what happens with sensitive posts (NSFW). Nostru covers a post when its author marked it,
        with a content warning or a hashtag such as #nsfw; it does not look at the pictures. Words hide posts in the feeds and in{' '}
        <strong>Live</strong>, not on a profile, in an open post or in what you search. The filters are the same for all accounts
        on this computer, and stand in <strong>Settings</strong>, <strong>Feed, filters, translation</strong> too. The words are in{' '}
        <strong>Blocked and muted</strong> there, next to the people whom you do not want to see.
      </P>
      <P>
        Under the first post in another language stands <strong>Translate from</strong> with its name. Press it: Chrome downloads that language, once, and translates on your
        computer, so the post goes nowhere. From then on posts in that language are translated by themselves, and <strong>Show the original</strong> is under each. Whether
        that happens by itself, when you ask or never, into which language, and which ones you read anyway, is in{' '}
        <strong>Settings</strong>, <strong>Feed, filters, translation</strong>, <strong>Translation</strong>. For a very short post Nostru goes by the language in which its author mostly writes. Private messages from others and articles are translated in the same way, and never leave your computer for it. Of an article you see the title and the summary translated in the feed, and the whole text once you open it; code in it stays as it is.
      </P>
      <P>
        <strong>Search</strong> finds people while you type: by name, by address, such as name@nostru.net, or by npub and nprofile. Those you
        follow come first, then your network, then those whom many follow. Many people share a name, so look at the address under it too. Press Enter to
        search posts, or choose <strong>People</strong>, <strong>Articles</strong> or <strong>Pictures and videos</strong>.
      </P>
      <P>
        Before you type anything, <strong>Search</strong> shows more to discover. <strong>I am lucky</strong> picks a post, an article or a person at random, from the people around those
        you follow, whom you do not follow yet. Press the button again for another one. Posts come from any day of the last year. What you
        muted, blocked or filtered does not come up, and sensitive posts only if you chose <strong>Show</strong> for them.
      </P>
      <P>
        <strong>Follow packs</strong> are lists of people that others made. Read what they post, or open{' '}
        <strong>People</strong> to follow them together; tap a name to leave it out.
      </P>
      <P>
        <strong>Feeds</strong> starts with what your network liked most in the last day, counted on your device.
        The others are made by services of other people. Some are slow, and some no longer answer.
      </P>

      <H2>Lives</H2>
      <P>
        <strong>Live</strong> in the menu shows who is live now and what was announced, first from your network.
        The box above them searches titles, hosts and topics. You can also
        paste the link or the code of a live into <strong>Search</strong>. Press <strong>Watch</strong> to start the video. Until then its
        server learns nothing about you; after that it sees your internet address, like every site with video. The video needs a recent
        Chrome. Where it does not play, <strong>Open it on zap.stream</strong> shows it in a tab. Drag the line above the chat to
        make the picture larger or smaller; a double-click puts it back.
      </P>
      <P>
        What you write in the chat is public, and so are zaps. Pictures of others in the chat wait for a click. Nostru looks for messages
        on your own relays; when you watch or write, also on those that the live names. <strong>Announced by</strong> stands where
        somebody else signed the live, often the service that carries it: anyone can put the name of another person on a live.
      </P>
      <P>
        To be live yourself, press <strong>Go live</strong> there. It works in a tab, since Chrome does not ask for the camera in the side
        panel. The video goes straight from your computer to each viewer, with no server in between. People that you follow
        come in at once, 8 at a time, and they need Nostru. If you leave <strong>Others can ask to come in</strong> on, you see who asks, and
        press <strong>Let in</strong> or <strong>No</strong>; they learn nothing about your computer before that. <strong>Stop requests</strong> ends it.
        <strong>Tell people</strong> stays there all the time: it opens a post with the title, the way to your live, and a line for those who
        do not have Nostru yet. You only write what is new, such as a guest. <strong>Change the title</strong> does it for everyone who watches. You and your viewers can learn each other&apos;s internet address. Everyone can see
        the title, that you are live, and the chat. Nothing is recorded. Keep the tab open: closing it stops the picture. Some networks,
        often those of companies and phones, do not let two computers reach each other; Nostru then says so.
      </P>

      <P>
        Up to 5 guests can come on the screen of your live, with their camera or only their voice. Someone who watches presses{' '}
        <strong>Ask to come on the screen</strong> and you press <strong>Bring in</strong>, or you invite them with the sign next to their name.
        Their camera goes on only when they press it themselves. The picture is shared out among all; click a name to show that person
        large, or <strong>Everyone</strong>. When you show your screen, it is large by itself. You can mute a guest, take them off the
        screen or remove them from the live, and hide a chat message, or all that someone writes, from everyone in the live. Other people
        on Nostr may still find it, since the chat lies on public relays. Your computer puts the pictures together, so guests and viewers do not
        learn each other&apos;s internet address, only you do. Headphones keep echo away.
      </P>
      <P>
        A zap in a live shows as a bubble over the picture, for everyone in it, with its comment. From 1,000 sats it also stays above the
        chat: 2 minutes, from 5,000 sats 5 minutes, from 21,000 sats 20 minutes and from 100,000 sats an hour. Zaps on the posts of the host
        about the live count too, also from other apps. Nostru shows a bubble only when the wallet service of the host signed the zap; to
        know its key, it asks that service once you watch or write. In a live straight from a computer you can also send reactions. They go
        from computer to computer: nobody signs them, and no relay sees them.
      </P>

      <H2>Mutes and bookmarks</H2>
      <P>
        Whom you mute and which posts you save is encrypted, so that only you can read it. Other apps that know private lists show the same,
        and Nostru takes over what you changed there. People and posts added by older versions, or by apps without private lists, may still be
        open for everyone. Then <strong>Make them private</strong> stands above them, in <strong>Saved</strong> and in <strong>Settings</strong>,{' '}
        <strong>Blocked and muted</strong>, and encrypts them too. Relays may keep the old list. When nothing is open, <strong>Only you can read this
        list</strong> stands there.
      </P>

      <H2>Web bookmarks</H2>
      <P>
        Recommend a web page to everyone: open it next to Nostru, go to its comments and press <strong>Recommend this page to everyone</strong>. Or in{' '}
        <strong>Saved</strong>, <strong>Web pages</strong>, press <strong>Add a page</strong>. Give it a title, a few words and topics. It is public, also in other Nostr
        apps, with the address of the page; what you want to keep for yourself goes to your notes. Under <strong>From people you follow</strong> stand their pages. You can
        change or delete yours at any time, and others can like, zap and comment on them.
      </P>

      <H2>Lightning invoices</H2>
      <P>
        An invoice in a post or a message shows its amount, what it is for and until when it can be paid. With a wallet connected,{' '}
        <strong>Pay</strong> asks once more before it sends the money. Otherwise use the QR code. The money goes to whoever made the invoice,
        who may not be the person who posted it, and a payment cannot be taken back.
      </P>

      <H2>Private messages</H2>
      <P>
        To write to someone, open their profile and press the envelope. Nostru sends the new kind of private message (NIP-17):
        relays see that this person gets a message, but not who wrote it. It goes to the relays that the person chose for messages.
        Like every server, a relay still sees your internet address.
      </P>
      <P>
        To receive such messages, you need a public list of relays too. In <strong>Messages</strong>, choose up to three and press{' '}
        <strong>Publish the list</strong>. If you already made one in another app, Nostru uses it. <strong>Check them</strong> gives each relay an empty
        message as a stranger would. Many paid relays refuse it, and then nobody can write to you there.
      </P>
      <P>
        Some apps know only the old kind (NIP-04), where relays see who writes to whom, and when. Nostru tells you before you start
        such a conversation. When someone writes to you in the old way, your answer goes in the old way, so that they can read it.
        If they can get the new kind, press <strong>Switch to NIP-17</strong>.
      </P>

      <P>
        Put the mouse on a message to react to it, answer it or copy it. Reactions and answers are as private as the messages, and work in new
        conversations (NIP-17). People you do not follow and never wrote to wait under <strong>Message requests</strong>, without a notification.
        The pin next to a conversation keeps it at the top.
      </P>
      <P>
        <strong>Find in messages</strong> looks through names and words, on your computer only, and a click opens the message that it found. Next to it you choose the order.
        Put the mouse on a conversation to archive or delete it. An archived one waits under <strong>Archived</strong> until something new is written in it. A deleted one goes away
        here, and Nostru asks your relays to delete it, which not every relay does; the other person keeps their copy.
        In <strong>Message requests</strong>, <strong>Delete all</strong> clears the whole list.
      </P>
      <P>
        What you read, pin, archive or delete stays on this computer. To have it the same on the others, turn on <strong>Same messages on all your computers</strong>,
        under your conversations, on each of them. Encrypted copies then go to your relays, with your links to groups. Relays can see when they change, not what they say.
        With your key on a phone, the app there may ask you each time, so Nostru waits a few minutes and sends many changes at once.
      </P>
      <P>
        Under the three dots next to a message is <strong>Edit</strong>, for your own words in new conversations (NIP-17), and <strong>Delete</strong>, for you only or for everyone.
        Nobody can change a message that went out, so Nostru sends it again with the old date and takes the old one back. The others see one message, marked as edited, if their app knows how;
        another app may show both, or keep what you deleted.
      </P>
      <P>
        Above the box where you write, next to the clock, you choose whether your messages in this conversation stay or disappear after 1 hour, 1 day, 1 week or 30 days.
        It counts from when you send, for what you write from then on; the others choose for themselves. Each message says when it disappears. Nostru then takes it away here, and
        relays that follow the rule (NIP-40) delete it. Someone can still copy it in time, and another app may keep it. Only in new conversations (NIP-17).
      </P>
      <P>
        <strong>New message</strong> in <strong>Messages</strong> starts a conversation with one person, a group of up to ten people, or notes to
        yourself. Everyone in a group sees who else is in it. Each
        person has a colour there, the same one for everybody. The paperclip sends
        files of up to 20 MB. Nostru encrypts them on your computer first, so the server that keeps them cannot open them. Pictures lose the place
        and the camera; other files go out as they are.
      </P>
      <P>
        To bring more people into a group, press the line with how many you are, under its name, then <strong>Add people</strong>. Or press{' '}
        <strong>Copy a link to join</strong> and give the link to someone: they paste it in <strong>New message</strong> and press <strong>Ask to join</strong>,
        and you answer with <strong>Let them in</strong>. The link is good for 7 days, on the computer where you made it, or on all of them with <strong>Same messages on all your computers</strong>. New people see only what is written from then on.
        Nobody can be taken out of a group; make another one for that. When somebody came in since you last wrote, Nostru says so above the box.
      </P>
      <P>
        The microphone next to it records your voice, for up to ten minutes. The recording waits above the box: listen to it, and give it a name if you like. The arrow sends it.
        In your notes the search finds it by its name, or by the words that you write with it, and <strong>Files</strong> shows them all.
        For words that come to you later, put the mouse on the note and press <strong>Write something with it</strong>.
        Chrome asks for your permission only when Nostru is open in a tab. Allow it there once, and it works in the side panel too.
      </P>
      <P>
        <strong>Notes</strong> in the menu, or under <strong>More</strong>, opens the notes to yourself. They are encrypted, and go to your own message relays,
        so that you have them on every computer. A copy, encrypted too, stays on this one, in case a relay drops old messages.
      </P>
      <P>
        Press <strong>New label</strong>, or choose a label, and what you write next gets it. The button with the ticks makes a checklist of what
        you write. Put the mouse on a note to pin it, set a reminder, change its text or label, copy it, write a post with it, put it in the
        archive or delete it. The search looks through words, labels and names of files, in the archive too. The three dots next to it save all
        notes in a file, or send them to your relays again.
      </P>
      <P>
        To keep something there, choose <strong>Save to your notes</strong> in the <strong>...</strong> menu of a post or next to a message, or{' '}
        <strong>Save this page to your notes</strong> above the comments of a web page. Pick a label, then send it. When you open that page again,
        the line above the feed says that you have notes about it. In a new post, the plus has <strong>Save to your notes instead</strong>.
      </P>

      <P>
        A note can lead to another one. Type <strong>[[</strong> and choose the note, whose first line is its name. Change that line later, and the links follow. Press the link in a note to open the other,
        with all the notes that name it. A link to a name that no note has yet starts that note.
      </P>

      <H2>GIFs</H2>
      <P>
        Right-click a GIF on any web page, or in a post, and choose <strong>Keep this GIF in Nostru</strong>. Then <strong>GIF</strong>
        has it, under an answer or a message, and in a new post under the plus. In search results, open the GIF first: the small one is often only a still picture. Under a
        post, the GIF goes to your picture servers. In a private message, the other person loads it from the site it came from. The smiley next to it
        opens the emojis.
      </P>

      <H2>Pictures</H2>
      <P>
        Click a picture to see it on the whole screen. The next click shows it in its own size, or enlarged when it is small, and one more
        closes it. You can also zoom with <strong>+</strong> and <strong>-</strong>, the wheel of the mouse or two fingers, and drag the picture to
        move it. <strong>0</strong> brings all of it back, the arrow keys go to the next picture of the post, and Esc closes.
      </P>

      <H2>Discreet mode</H2>
      <P>
        Press <strong>More</strong>, <strong>Blur messages and amounts</strong> when others can see your screen. Private messages and the amounts in your wallet are blurred, and show when the
        mouse is on them. Theme, color, text size and the compact view are in <strong>Settings</strong>, <strong>Appearance</strong>.
        There, <strong>Menu</strong> moves the menu to the left or to the right. In a tab, <strong>More</strong>, <strong>Use the full width</strong> fills the window, up to the room that the round button needs.
      </P>

      <H2>Two columns</H2>
      <P>
        In a tab with enough room, what you open stands at the right, and the list that you came from stays at the left. On top of the
        right column you see how you came there, and a click goes back to an earlier step. The pin, <strong>Keep open</strong>, holds
        the column, for example your notes or a live, and the rest then opens at the left. The cross closes it.
        <strong>Settings</strong>, <strong>Appearance</strong>, <strong>Two columns</strong> goes back to one.
      </P>

      <H2>The number on the icon</H2>
      <P>
        It says how much is new, in the color of its kind: violet for messages, orange for zaps, blue for answers and mentions, pink for reactions, turquoise for reposts.
        When several kinds are new, the number is red, and the strokes of the N take their colors. It goes away when you
        open <strong>Notifications</strong> and <strong>Messages</strong>. A green edge around the N is something else: the page that you are on has comments.
        Rest the mouse on the icon to read it all in words.
      </P>
      <P>
        In <strong>Notifications</strong> they stand by day, and you can look at answers, reactions or zaps alone.
        News come at once while Chrome is open, also with Nostru closed: it stays connected to your relays. To end that, turn off both switches in{' '}
        <strong>Settings</strong>, <strong>Notifications</strong>.
      </P>

      <H2>Side panel or tab</H2>
      <P>
        The Nostru icon opens the side panel. To change that quickly, right-click the icon and choose <strong>Open Nostru in a tab from now on</strong> or{' '}
        <strong>Open Nostru in the side panel from now on</strong>. It is also in <strong>Settings</strong>,{' '}
        <strong>Appearance</strong>, <strong>Open Nostru in</strong>.
      </P>
      <P>
        <button type="button" onClick={() => void openWelcome()} className="text-accent hover:underline font-medium">
          Show the welcome page
        </button>
      </P>

      <H2>Your SP address</H2>
      <P>
        Open the Wallet screen, then <strong>Silent Payments</strong>, and press{' '}
        <strong>Turn on Silent Payments</strong>. Nostru makes a payment key, asks you to save it, and
        shows your address (<Code>sp1...</Code>). Senders can use any wallet that supports Silent Payments.
      </P>
      <P>
        Others see the address on your profile only after you press <strong>Put on my profile</strong>. See{' '}
        <NavLink label="Payment key" onNavigate={onNavigate} target="identity" /> for how to keep it safe.
      </P>
    </>
  );
}

function SpSection(_: SectionProps) {
  return (
    <>
      <H2>How Silent Payments work</H2>
      <P>
        Bitcoin Silent Payments (BIP-352) let a sender pay you using only your static
        payment code. Each payment produces a unique on-chain output - no address reuse,
        no clustering, no link between two payments to the same address.
      </P>
      <P>
        Nostru looks for them on your computer, and your keys stay there.
      </P>

      <H2>What you can do</H2>
      <ul className="list-disc list-inside space-y-1 mb-3">
        <Li>See the address of anyone who put one on their profile</Li>
        <Li>Give your own address to anyone from the Wallet screen</Li>
        <Li>Scan for incoming payments locally (needs the helper program)</Li>
        <Li>Sweep received UTXOs to any Bitcoin address</Li>
        <Li>Put your address on your profile, or take it off again</Li>
      </ul>

      <H2>Privacy trade-offs</H2>
      <P>
        An address on your profile tells everyone that you accept Bitcoin there. Nobody can see on the
        blockchain what you received. Without it on your profile, only the people you give it to can pay you.
      </P>
      <P>
        Relays may keep an old address after you remove it, so payments can still arrive there. Nostru keeps
        the key and can still find them.
      </P>
    </>
  );
}

function IdentitySection(_: SectionProps) {
  return (
    <>
      <H2>A key only for payments</H2>
      <P>
        Your payment address comes from a payment key that has nothing to do with your Nostr key. Someone who
        gets your nsec cannot find or spend your payments with it.
      </P>

      <H2>Save it</H2>
      <ul className="list-disc list-inside space-y-1 mb-3">
        <Li>It is a secret, like your nsec. The address you give to people starts with <Code>sp1</Code>.</Li>
        <Li>It starts with <Code>nostrupay1</Code>. In the Wallet screen, press <strong>Payment key</strong> to see it again. If you used other keys before, the button reads <strong>Payment keys</strong> and shows them all.</Li>
        <Li>Your nsec and your password do not bring it back. Without it, the money is lost.</Li>
        <Li>On another computer, press <strong>I already have a payment key</strong> and paste it.</Li>
        <Li>Each address has its own payment key. <strong>New address</strong> gives you a new one of each. Keep the old key too: only it can spend what still arrives at the old address.</Li>
      </ul>

      <H2>Keep the key out of the browser</H2>
      <P>
        Another wallet can hold the key that spends, for example one on a phone without internet. Copy its <strong>scan key</strong>{' '}
        (<Code>spscan1...</Code>), then in the Wallet screen press <strong>Use another wallet</strong> and paste it.
      </P>
      <ul className="list-disc list-inside space-y-1 mb-3">
        <Li>Nostru shows the address, puts it on your profile if you want, and finds the payments to it.</Li>
        <Li>Nostru cannot spend them, and nobody who breaks into this browser can. Whoever gets the scan key sees the payments, so keep it to yourself.</Li>
        <Li>The change that the other wallet sends back to itself does not show here.</Li>
        <Li>This also works when your Nostr key is in a signer app.</Li>
      </ul>

      <H2>Older addresses</H2>
      <P>
        Earlier versions showed an address worked out from your npub, or a numbered one
        (&quot;Det.&quot;). In the Wallet screen, choose the old address under <strong>Look for payments to</strong>{' '}
        to find and move that money. Every payment key you replace stays in the same list.
      </P>
    </>
  );
}

function ScanSection(_: SectionProps) {
  return (
    <>
      <H2>Installing the helper program</H2>
      <P>
        Scanning is done by a small Python program on your computer (<Code>host.py</Code>). Your scan key never leaves your device.
      </P>
      <ol className="list-decimal list-inside space-y-2 mb-3">
        <Li>Clone the repo: <Code>git clone https://github.com/i2dor/nostru</Code></Li>
        <Li>Enter the tools dir: <Code>cd nostru/tools/nostru-sp</Code></Li>
        <Li>Run: <Code>python3 install.py --extension-id=YOUR_ID</Code><br />Your extension ID is shown in the Wallet screen setup wizard. If you already have the code, get the new one with <Code>git pull</Code> before this step.</Li>
        <Li>Verify: <Code>python3 install.py --verify</Code></Li>
      </ol>

      <H2>Birthday height</H2>
      <P>
        The block where the search starts. Too early only takes longer; too late misses payments.
      </P>
      <P>
        For an address made here, leave it empty: Nostru knows the day and starts a day earlier. For any other address,
        such as one from a payment key that you pasted, fill in the block. <strong>Find it for me</strong> then guesses it
        from your oldest post on your relays.
      </P>

      <H2>New payments</H2>
      <P>
        A new payment shows in a search after its first confirmation. To see it sooner, use <strong>Check tx</strong>{' '}
        with its transaction ID.
      </P>

      <H2>Scan backends</H2>
      <ul className="list-disc list-inside space-y-2 mb-3">
        <Li><strong>SP index</strong> - default. Fast. Asks an index server for public data about each block (BlindBit v1); the default is silentpayments.dev. The server sees your IP, the blocks that you search and in which block a match may be, never your key. Payments under 600 sats are left out, and so is money already moved, unless you tick <strong>Also show payments that you already moved</strong>. Nostru then reads the blocks with a match whole from the block explorer.</Li>
        <Li><strong>Esplora</strong> - no index needed. Fetches raw blocks locally. Limited to 20 blocks per run.</Li>
      </ul>

      <H2>After scanning</H2>
      <P>
        Found UTXOs appear in the Wallet screen. With more than one, untick those that should stay. Enter an address that starts with bc1 and a fee rate,
        then click <strong>Build sweep transaction</strong>. The helper program signs on your computer. You can copy the raw transaction or broadcast it through the block explorer that you chose.
      </P>
    </>
  );
}

function NwcSection(_: SectionProps) {
  return (
    <>
      <H2>What is NWC?</H2>
      <P>
        Nostr Wallet Connect (NWC) lets Nostru communicate with a Lightning wallet using
        a Nostr-based protocol. You paste a connection URI from your wallet; Nostru uses
        it to request invoices and send zaps. Your wallet remains in control of funds.
      </P>

      <H2>Setup</H2>
      <ol className="list-decimal list-inside space-y-2 mb-3">
        <Li>Open your Lightning wallet and generate a NWC connection string (<Code>nostrwalletconnect://...</Code>).</Li>
        <Li>Give the connection a small budget in your wallet, such as what you zap in a month: whoever has the string can spend that much.</Li>
        <Li>Open the Wallet tab in Nostru and paste the URI.</Li>
        <Li>Click <strong>Connect</strong>. Your balance appears once the wallet responds.</Li>
      </ol>

      <H2>Private zaps</H2>
      <P>
        Under <strong>Who sees that it is from you</strong>, choose <strong>Only them</strong>. Everyone then sees the amount and the post, but
        not your name or your comment. Whoever gets the zap sees both, in an app that reads private zaps, such as Nostru, Damus or Amethyst; in
        other apps it comes from someone unknown. Your wallet and their Lightning service know of the payment as always. In{' '}
        <strong>Notifications</strong>, Nostru shows you who sent you a private zap. If your key is on your phone, press <strong>See who sent it</strong>.
      </P>

      <H2>Addresses that somebody else changes</H2>
      <P>
        Websites and other extensions cannot reach what is in Nostru. But a program on your computer, or an extension that may use the clipboard,
        can put another address in the place of the one that you copied. So when you copy an address, Nostru says how it begins and ends: compare
        both after you paste it. And when a Lightning address or one of your <strong>Ways to pay you</strong> is changed on your profile, but not
        from here, Nostru shows the old one and the new one at the top. Press <strong>It was me</strong> if you did it in another app. If not,
        somebody else has your secret key.
      </P>

      <H2>Zapping</H2>
      <P>
        With NWC connected, a Zap button appears on profiles and notes. Enter an amount
        and optional comment - Nostru fetches the LNURL or invoice and pays via your
        wallet automatically. The receipt goes to the relays that you read and to those that the other person reads.
      </P>
      <P>
        Without a connected wallet, scan the QR code with any Lightning app. Nostru then sees by itself that you paid, as soon as the
        service of the other person says so; that can take some minutes. Some Lightning addresses take payments but not zaps: Nostru says so before you pay, since nothing would show
        on Nostr.
      </P>
      <P>
        From 10,000 sats, Nostru asks once more. If your wallet does not answer in time, look there first: <strong>Try again</strong> uses the same
        invoice, which can be paid only once. Under <strong>Notifications</strong> you see who zapped you and how much. When your Lightning address did not
        confirm a zap, it says so there, since anyone can write such a receipt.
      </P>

      <H2>Security</H2>
      <P>
        The NWC URI is a bearer credential. Anyone who obtains it can spend from your
        wallet up to the configured limit. Treat it like your nsec - never share it,
        screenshot it, or paste it in shared documents.
      </P>
    </>
  );
}

function ExtLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-accent hover:underline font-medium"
    >
      {children}
    </a>
  );
}

function ContributeSection(_: SectionProps) {
  return (
    <>
      <H2>New versions</H2>
      <P>
        When there is a new version, a line at the top of Nostru offers <strong>Update</strong>. The first time, you choose the folder that you
        loaded in Chrome, and Chrome asks whether Nostru may write there. Nostru then gets the new version from GitHub, checks that it is the one
        that the maker signed, and starts again. Unlock it with your password; your accounts stay where they are. To look yourself, open{' '}
        <strong>Settings</strong> and press <strong>Look for a new version</strong>.
      </P>

      <H2>Open source</H2>
      <P>
        Nostru is open source and free to use, study, and build on. If the idea of
        connecting Nostr identities to Bitcoin Silent Payments resonates with you,
        contributions of any kind are welcome.
      </P>
      <P>
        <ExtLink href="https://github.com/i2dor/nostru">github.com/i2dor/nostru</ExtLink>
      </P>

      <H2>Help Nostru grow</H2>
      <P>
        Under <strong>More</strong>, <strong>Help Nostru grow</strong> is the place to tell what you would like, what does not work or what you enjoy. It goes to the account of Nostru
        as a private message, and the answer comes to your <strong>Messages</strong>. There you can also send sats, if you want, vote when Nostru asks something, and under <strong>Spread the word</strong> take the link to Nostru or write a post about it.
        Nothing else in Nostru asks you for it.
      </P>

      <H2>Ways to get involved</H2>
      <ul className="list-disc list-inside space-y-2 mb-3">
        <Li>
          <strong>Found a bug?</strong> Open an issue on GitHub with steps to reproduce.
          The more specific, the faster it gets fixed.
        </Li>
        <Li>
          <strong>Have an idea?</strong> Open a GitHub issue tagged "enhancement". No
          idea is too small - UX friction, missing features, rough edges.
        </Li>
        <Li>
          <strong>Want to code?</strong> Fork the repo, make your change, open a PR.
          Check open issues for things already on the list.
        </Li>
        <Li>
          <strong>Know Nostr protocol?</strong> NIP-352 (kind:30352) is a draft. If
          you see gaps or improvements to the spec,{' '}
          <a
            href="https://github.com/i2dor/nostru/blob/main/docs/nip-352.md"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline hover:no-underline"
          >open a discussion</a>.
        </Li>
        <Li>
          <strong>Speak another language?</strong> The README has translations - adding
          or improving one is a great first contribution.
        </Li>
      </ul>

      <H2>Discuss on Nostr</H2>
      <P>
        For questions, feedback, or just to say the project exists:{' '}
        <ExtLink href="https://njump.me/npub17ph4attxued865ehp9j6dtfhpzj9az55wvur8dzq6t4y633qveuqvn9wf7">
          @nostru on Nostr
        </ExtLink>
      </P>
    </>
  );
}

const CONTENT: Record<Section, (props: SectionProps) => React.ReactElement> = {
  start:      StartSection,
  sp:         SpSection,
  identity:   IdentitySection,
  scan:       ScanSection,
  nwc:        NwcSection,
  contribute: ContributeSection,
};

export function HelpScreen() {
  const [active, setActive] = useState<Section>('start');
  const Content = CONTENT[active];

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <nav className="flex overflow-x-auto shrink-0 border-b border-zinc-100 dark:border-zinc-800 px-2 gap-0.5 py-1.5">
        {SECTIONS.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            onClick={() => setActive(id)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] whitespace-nowrap transition-colors ${
              active === id
                ? 'bg-accent/10 text-accent font-medium'
                : 'text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'
            }`}
          >
            <Icon size={12} />
            {label}
          </button>
        ))}
      </nav>
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <Content onNavigate={setActive} />
        <p className="text-xs text-zinc-400 mt-6 select-text">
          Nostru {versionLabel()}
        </p>
      </div>
    </div>
  );
}
