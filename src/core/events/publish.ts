import type NDK from '@nostr-dev-kit/ndk';
import { NDKEvent, NDKRelaySet } from '@nostr-dev-kit/ndk';
import { fetchLatestEvent, recordPublished } from './fetch';
import { ListNotFoundError, UncertainRelaysError } from './lists';
import { buildReplyTags } from './nip10';
import { buildCommentTags, COMMENT_KIND, VOICE_REPLY_KIND } from './nip22';
import { VOICE_KIND } from './media';
import { withClient } from './client';
import { pageCommentTags } from '../pages/comments';
import { HIGHLIGHT_KIND, highlightTags, type Passage } from '../pages/highlights';

function nextTs(oldTs: number | undefined): number {
  return Math.max(Math.floor(Date.now() / 1000), (oldTs ?? 0) + 1);
}

export interface Post { kind: number; content: string; tags: string[][] }

export const noteOf = (content: string, tags: string[][] = []): Post => ({ kind: 1, content, tags });

// `at`: the date that it carries, for a post that goes out later
export async function signPost(ndk: NDK, { kind, content, tags }: Post, at?: number): Promise<NDKEvent> {
  const event = new NDKEvent(ndk, {
    kind,
    content: content.trim(),
    tags: await withClient(kind, tags),
    ...(at === undefined ? {} : { created_at: at }),
  });
  await event.sign();
  return event;
}

export async function publishPost(ndk: NDK, post: Post): Promise<NDKEvent> {
  const event = await signPost(ndk, post);
  await event.publish();
  return event;
}

const publishText = (ndk: NDK, kind: number, content: string, tags: string[][]) => publishPost(ndk, { kind, content, tags });

export const publishNote = (ndk: NDK, content: string, tags: string[][] = []) => publishPost(ndk, noteOf(content, tags));

// Notes answer notes (NIP-10). Everything else, such as a picture, a video or a comment, gets a comment (NIP-22).
export function publishReply(ndk: NDK, parent: NDKEvent, content: string, tags: string[][] = []): Promise<NDKEvent> {
  return (parent.kind ?? 1) === 1
    ? publishText(ndk, 1, content, [...buildReplyTags(parent), ...tags])
    : publishText(ndk, COMMENT_KIND, content, [...buildCommentTags(parent), ...tags]);
}

// Only a voice (NIP-A0): its text is the address of the recording and nothing else
export const voiceOnly = (url: string, tags: string[][]): Post => ({ kind: VOICE_KIND, content: url, tags });

// An answer to a note stays a note, with the recording in it, because talks between notes hold nothing else (NIP-10, NIP-22)
export function publishVoiceReply(ndk: NDK, parent: NDKEvent, url: string, tags: string[][]): Promise<NDKEvent> {
  return (parent.kind ?? 1) === 1 ? publishReply(ndk, parent, url, tags) : publishText(ndk, VOICE_REPLY_KIND, url, [...buildCommentTags(parent), ...tags]);
}

// A comment on a web page (NIP-22, NIP-73)
export function publishPageComment(ndk: NDK, page: string, content: string, tags: string[][] = []): Promise<NDKEvent> {
  return publishText(ndk, COMMENT_KIND, content, [...pageCommentTags(page), ...tags]);
}

// Words marked on a web page (NIP-84), with what the user says about them
export const highlightOf = (passage: Passage, comment: string, tags: string[][] = []): Post =>
  ({ kind: HIGHLIGHT_KIND, content: passage.text, tags: [...highlightTags(passage, comment), ...tags] });

export const publishHighlight = (ndk: NDK, passage: Passage, comment: string, tags: string[][] = []): Promise<NDKEvent> =>
  publishPost(ndk, highlightOf(passage, comment, tags));

// Every relay in use, plus the ones that handed us the post: each keeps its own copy
export function relaysHolding(ndk: NDK, event: NDKEvent): string[] {
  const urls = new Set(Array.from(ndk.pool.relays.values(), r => r.url));
  for (const relay of event.onRelays ?? []) urls.add(relay.url);
  return Array.from(urls);
}

const SEND_MS = 8000;

// To these relays. Done as soon as one took it, since a relay that is down would hold up the user; the others get it meanwhile.
export async function sendTo(ndk: NDK, event: NDKEvent, relayUrls: string[], ms = SEND_MS): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    event.once('relay:published', () => resolve());
    event.publish(NDKRelaySet.fromRelayUrls(relayUrls, ndk), ms).then(() => resolve(), () => reject(new Error('No relay took it. Check your internet connection and try again.')));
  });
}

export async function publishDeletion(ndk: NDK, eventId: string, eventKind: number, relayUrls: string[] = [], address: string | null = null): Promise<void> {
  const event = new NDKEvent(ndk);
  event.kind = 5;
  event.content = '';
  event.tags = [['e', eventId], ...(address ? [['a', address]] : []), ['k', String(eventKind)]];
  await event.sign();
  if (relayUrls.length > 0) await event.publish(NDKRelaySet.fromRelayUrls(relayUrls, ndk));
  else await event.publish();
}

interface PublishProfileOptions { force?: boolean }

export async function publishProfile(
  ndk: NDK,
  metadata: Record<string, string>,
  options?: PublishProfileOptions,
): Promise<NDKEvent> {
  const user = await ndk.signer!.user();
  const pubkey = user.pubkey;

  const result = await fetchLatestEvent(ndk, { kinds: [0], authors: [pubkey] });

  if (result.status === 'uncertain') throw new UncertainRelaysError(result.responded, result.total);
  if (result.status === 'not_found' && !options?.force) {
    throw new ListNotFoundError(0, result.responded, result.total);
  }

  let existingContent: Record<string, unknown> = {};
  let existingTags: string[][] = [];
  let existingTs: number | undefined;

  if (result.status === 'found') {
    const parsed: unknown = JSON.parse(result.event.content);
    // Reject non-object JSON (null, array, string) to avoid corrupt overwrites
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('Invalid profile JSON: not an object');
    }
    existingContent = parsed as Record<string, unknown>;
    existingTags = result.event.tags;
    existingTs = result.event.created_at;
  }

  // Merge: start from existing, overwrite with new values, delete empty-string keys
  const merged: Record<string, unknown> = { ...existingContent };
  for (const [k, v] of Object.entries(metadata)) {
    if (v === '') {
      delete merged[k];
    } else {
      merged[k] = v;
    }
  }

  const event = new NDKEvent(ndk, {
    kind: 0,
    content: JSON.stringify(merged),
    tags: existingTags,
    created_at: nextTs(existingTs),
  });
  await event.sign();
  await event.publish();
  recordPublished(pubkey, 0, event);
  return event;
}
