// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from 'vitest';
import { sanitizeHtml } from '../../core/sanitize';

describe('ArticleView sanitization (B5)', () => {
  beforeAll(() => {
    // jsdom window must be available for DOMPurify
    expect(typeof window).toBe('object');
  });

  it('strips script tags (XSS)', () => {
    const result = sanitizeHtml('<p>hello</p><script>alert(1)</script>');
    expect(result).not.toContain('<script');
    expect(result).toContain('hello');
  });

  it('strips event handlers (XSS)', () => {
    const result = sanitizeHtml('<img src="https://example.com/img.png" onerror="alert(1)">');
    expect(result).not.toContain('onerror');
  });

  it('strips data: images', () => {
    const result = sanitizeHtml('<img src="data:image/png;base64,abc">');
    expect(result).not.toContain('<img');
  });

  it('strips http: images', () => {
    const result = sanitizeHtml('<img src="http://example.com/img.png">');
    expect(result).not.toContain('<img');
  });

  it('allows https: images', () => {
    const result = sanitizeHtml('<img src="https://example.com/photo.jpg" alt="">');
    expect(result).toContain('<img');
    expect(result).toContain('https://example.com/photo.jpg');
  });

  it('strips class and style attributes (FORBID_ATTR)', () => {
    const result = sanitizeHtml('<p class="foo" style="color:red">text</p>');
    expect(result).not.toContain('class=');
    expect(result).not.toContain('style=');
    expect(result).toContain('text');
  });

  it('strips id attributes (FORBID_ATTR)', () => {
    const result = sanitizeHtml('<div id="secret">content</div>');
    expect(result).not.toContain('id=');
    expect(result).toContain('content');
  });

  it('allows safe html tags (links, headings)', () => {
    const result = sanitizeHtml('<h1>Title</h1><p>text with <a href="https://example.com">link</a></p>');
    expect(result).toContain('<h1>');
    expect(result).toContain('<a ');
    expect(result).toContain('https://example.com');
  });

  it('handles empty string without throwing', () => {
    expect(() => sanitizeHtml('')).not.toThrow();
    expect(sanitizeHtml('')).toBe('');
  });
});
