import { NDKUser, type NDKEncryptionScheme, type NDKSigner, type NostrEvent } from '@nostr-dev-kit/ndk';
import { ask, signRemote, type RemoteSession } from './signer';

// Lets everything that publishes from Nostru sign through the signer app
export class RemoteNdkSigner implements NDKSigner {
  private readonly session: RemoteSession;

  constructor(session: RemoteSession) {
    this.session = session;
  }

  get pubkey(): string { return this.session.pubkey; }
  get userSync(): NDKUser { return new NDKUser({ pubkey: this.session.pubkey }); }
  async user(): Promise<NDKUser> { return this.userSync; }
  async blockUntilReady(): Promise<NDKUser> { return this.userSync; }

  async sign(event: NostrEvent): Promise<string> {
    if (event.kind === undefined) throw new Error('This event has no kind');
    const { kind, content, tags, created_at } = event;
    return (await signRemote(this.session, { kind, content, tags, created_at })).sig;
  }

  async encrypt(to: NDKUser, value: string, scheme: NDKEncryptionScheme = 'nip44'): Promise<string> {
    return ask(this.session, 'encrypt', b => (scheme === 'nip04' ? b.nip04Encrypt(to.pubkey, value) : b.nip44Encrypt(to.pubkey, value)));
  }

  async decrypt(from: NDKUser, value: string, scheme: NDKEncryptionScheme = 'nip44'): Promise<string> {
    return ask(this.session, 'decrypt', b => (scheme === 'nip04' ? b.nip04Decrypt(from.pubkey, value) : b.nip44Decrypt(from.pubkey, value)));
  }

  // The connection key belongs to the encrypted account and is never written anywhere else
  toPayload(): string { throw new Error('This signer cannot be saved'); }
}
