import { finalizeEvent, generateSecretKey, nip44 } from 'nostr-tools';
import { CHECK_MARK, handOver, type Answer } from './socket';

const GONE_AFTER = 10 * 60; // seconds; the relay may drop it then (NIP-40)

// A relay can be connected and still refuse messages, as many paid ones do for those who do not pay. The only way to
// know is to give it an envelope as a stranger would: under a key made for this once.
export async function checkMessageRelays(urls: string[], pubkey: string): Promise<Map<string, Answer>> {
  const answers = await Promise.all(urls.map(async url => {
    const key = generateSecretKey();
    const now = Math.floor(Date.now() / 1000);
    const envelope = finalizeEvent({
      kind: 1059,
      content: nip44.encrypt(CHECK_MARK, nip44.getConversationKey(key, pubkey)),
      tags: [['p', pubkey], ['t', CHECK_MARK], ['expiration', String(now + GONE_AFTER)]],
      created_at: now,
    }, key);
    return [url, await handOver(url, envelope, key)] as const;
  }));
  return new Map(answers);
}
