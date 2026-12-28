// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { sanitizeHtml } from './sanitize';

describe('sanitizeHtml (real function, B5)', () => {
  it('strips script tags (XSS)', () => {
    const result = sanitizeHtml('<p>hello</p><script>alert(1)</script>');
    expect(result).not.toContain('<script');
    expect(result).toContain('hello');
  });

  it('strips event handlers', () => {
    const result = sanitizeHtml('<img src="https://example.com/img.png" onerror="alert(1)">');
    expect(result).not.toContain('onerror');
  });

  it('strips data: images via DOMPurify hook (not regex)', () => {
    const result = sanitizeHtml('<img src="data:image/png;base64,abc">');
    expect(result).not.toContain('<img');
  });

  it('strips http: images via DOMPurify hook', () => {
    const result = sanitizeHtml('<img src="http://example.com/img.png">');
    expect(result).not.toContain('<img');
  });

  it('allows https: images', () => {
    const result = sanitizeHtml('<img src="https://example.com/photo.jpg" alt="">');
    expect(result).toContain('<img');
    expect(result).toContain('https://example.com/photo.jpg');
  });

  it('strips form elements (default DOMPurify config allows them, explicit allowlist blocks them)', () => {
    const result = sanitizeHtml('<form action="http://evil.com"><input name="x"></form>');
    expect(result).not.toContain('<form');
    expect(result).not.toContain('<input');
  });

  it('strips button elements', () => {
    const result = sanitizeHtml('<button onclick="steal()">Click me</button>');
    expect(result).not.toContain('<button');
  });

  it('strips select and textarea elements', () => {
    const result = sanitizeHtml('<select><option>x</option></select><textarea>text</textarea>');
    expect(result).not.toContain('<select');
    expect(result).not.toContain('<textarea');
  });

  it('adds target=_blank and rel=noopener noreferrer to http links', () => {
    const result = sanitizeHtml('<a href="http://example.com">link</a>');
    expect(result).toContain('target="_blank"');
    expect(result).toContain('rel="noopener noreferrer"');
  });

  it('adds target=_blank and rel=noopener noreferrer to https links', () => {
    const result = sanitizeHtml('<a href="https://example.com">link</a>');
    expect(result).toContain('target="_blank"');
    expect(result).toContain('rel="noopener noreferrer"');
  });

  it('allows nostr: links and adds target/rel', () => {
    const result = sanitizeHtml('<a href="nostr:npub1xyz">nostr link</a>');
    expect(result).toContain('href="nostr:npub1xyz"');
    expect(result).toContain('target="_blank"');
  });

  it('strips javascript: links (removes href)', () => {
    const result = sanitizeHtml('<a href="javascript:void(0)">click</a>');
    expect(result).not.toContain('href="javascript:');
  });

  it('allows safe structural tags', () => {
    const result = sanitizeHtml('<h1>Title</h1><p>text with <strong>bold</strong></p><ul><li>item</li></ul>');
    expect(result).toContain('<h1>');
    expect(result).toContain('<strong>');
    expect(result).toContain('<ul>');
    expect(result).toContain('<li>');
  });

  it('allows blockquote and code', () => {
    const result = sanitizeHtml('<blockquote><code>code here</code></blockquote>');
    expect(result).toContain('<blockquote>');
    expect(result).toContain('<code>');
  });

  it('handles empty string', () => {
    expect(() => sanitizeHtml('')).not.toThrow();
    expect(sanitizeHtml('')).toBe('');
  });
});
