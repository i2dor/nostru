import DOMPurify from 'dompurify';
import { safeUrl } from './events/media';

// Explicit allowlist: excludes dangerous tags (form, input, button, select, textarea, style, script, etc.)
const ALLOWED_TAGS = [
  'a', 'b', 'blockquote', 'br', 'code', 'del', 'em', 'h1', 'h2', 'h3',
  'h4', 'h5', 'h6', 'hr', 'i', 'img', 'li', 'ol', 'p', 'pre', 's',
  'span', 'strong', 'table', 'tbody', 'td', 'th', 'thead', 'tr', 'u', 'ul',
];

const ALLOWED_ATTR = [
  'alt', 'href', 'loading', 'src', 'title',
];

// Hook: strip images whose src is not https, or leads into the user's own network
DOMPurify.addHook('afterSanitizeAttributes', (node: Element) => {
  if (node.tagName === 'IMG') {
    const src = node.getAttribute('src') ?? '';
    if (!src.startsWith('https://') || !safeUrl(src)) {
      node.parentNode?.removeChild(node);
      return;
    }
    node.setAttribute('loading', 'lazy'); // whatever its author wrote: only what comes near the screen is asked for
    return;
  }

  if (node.tagName === 'A') {
    const href = node.getAttribute('href') ?? '';
    // Only allow http/https/nostr URLs
    if (!href.startsWith('http://') && !href.startsWith('https://') && !href.startsWith('nostr:')) {
      node.removeAttribute('href');
      return;
    }
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  }
});

// Extend default URI allowlist to include nostr: protocol
const ALLOWED_URI_REGEXP =
  /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp|nostr):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i;

export function sanitizeHtml(raw: string): string {
  return DOMPurify.sanitize(raw, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP,
  });
}
