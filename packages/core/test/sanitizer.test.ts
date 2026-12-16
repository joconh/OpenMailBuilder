import { describe, expect, it } from 'vitest';
import { sanitizeRichHtml } from '../src/index.js';

describe('allowlist HTML sanitizer', () => {
  it('keeps safe email and rich-text markup', () => {
    const input =
      '<h1 style="color:#0f766e;font-size:28px;">Hello</h1>' +
      '<p><strong>Bold</strong> <em>italic</em> <u>under</u> <a href="https://example.com" target="_blank">link</a></p>' +
      '<img src="https://example.com/a.png" alt="A">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td>Cell</td></tr></table>';
    const clean = sanitizeRichHtml(input);
    expect(clean).toContain('<h1 style="color:#0f766e;font-size:28px;">Hello</h1>');
    expect(clean).toContain('<strong>Bold</strong>');
    expect(clean).toContain('<em>italic</em>');
    expect(clean).toContain('<u>under</u>');
    expect(clean).toContain('href="https://example.com"');
    expect(clean).toContain('src="https://example.com/a.png"');
    expect(clean).toContain('<table role="presentation" width="100%"');
    expect(clean).toContain('<td>Cell</td>');
  });

  it('removes dangerous elements including their contents', () => {
    const input =
      '<p>Before</p><script>alert(1)</script><style>body{background:url(javascript:x)}</style>' +
      '<iframe src="https://evil.test">fallback</iframe><object data="x">obj</object>' +
      '<embed src="x"><form action="x"><input name="p"></form><meta http-equiv="refresh" content="0">' +
      '<link rel="stylesheet" href="x"><svg onload="x()"><circle /></svg><math><mi>x</mi></math>' +
      '<template><img src=x onerror=alert(1)></template><p>After</p>';
    const clean = sanitizeRichHtml(input);
    expect(clean).not.toMatch(/<(script|style|iframe|object|embed|form|meta|link|svg|math|template)\b/i);
    expect(clean).not.toContain('alert(1)');
    expect(clean).not.toContain('fallback');
    expect(clean).toContain('<p>Before</p>');
    expect(clean).toContain('<p>After</p>');
  });

  it('strips event handler attributes and unknown attributes', () => {
    const clean = sanitizeRichHtml(
      '<img src="https://example.com/a.png" onerror="alert(1)" onload=alert(2) data-x="1" alt="ok">' +
        '<p ONCLICK="x()" style="font-weight:bold" class="lead" id="intro" tabindex="0">Text</p>',
    );
    expect(clean).not.toMatch(/\son[a-z]+=/i);
    expect(clean).not.toContain('data-x');
    expect(clean).not.toContain('tabindex');
    expect(clean).toContain('alt="ok"');
    expect(clean).toContain('style="font-weight:bold"');
    expect(clean).toContain('class="lead"');
  });

  it('blocks javascript, vbscript, data and obfuscated URL schemes', () => {
    const vectors = [
      '<a href="javascript:alert(1)">x</a>',
      '<a href=" JaVaScRiPt:alert(1)">x</a>',
      '<a href="java&#115;cript:alert(1)">x</a>',
      '<a href="java&#x09;script:alert(1)">x</a>',
      '<a href="&#106;avascript:alert(1)">x</a>',
      '<a href="vbscript:msgbox(1)">x</a>',
      '<a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">x</a>',
      '<img src="javascript:alert(1)" alt="x">',
      '<img src="data:text/html;base64,PHNjcmlwdD4=" alt="x">',
    ];
    for (const vector of vectors) {
      const clean = sanitizeRichHtml(vector);
      expect(clean, vector).not.toMatch(/javascript:|vbscript:|data:text\/html/i);
      if (vector.includes('<img')) expect(clean, vector).toContain('src="#"');
      else expect(clean, vector).toContain('href="#"');
    }
    const safeImage = sanitizeRichHtml('<img src="data:image/png;base64,AAAA" alt="safe">');
    expect(safeImage).toContain('src="data:image/png;base64,AAAA"');
  });

  it('allows safe link schemes, relative URLs and merge tags', () => {
    const input =
      '<a href="mailto:hi@example.com">mail</a><a href="tel:+123">tel</a>' +
      '<a href="{{unsubscribe_url}}">unsub</a><a href="/account">account</a><a href="#top">top</a>';
    const clean = sanitizeRichHtml(input);
    expect(clean).toContain('href="mailto:hi@example.com"');
    expect(clean).toContain('href="tel:+123"');
    expect(clean).toContain('href="{{unsubscribe_url}}"');
    expect(clean).toContain('href="/account"');
    expect(clean).toContain('href="#top"');
  });

  it('neutralizes unsafe style attributes', () => {
    expect(sanitizeRichHtml('<p style="background:url(javascript:alert(1))">x</p>')).not.toContain('javascript');
    expect(sanitizeRichHtml('<p style="width:expression(alert(1))">x</p>')).not.toContain('expression');
    expect(sanitizeRichHtml('<p style="behavior:url(x.htc)">x</p>')).not.toContain('behavior');
    expect(sanitizeRichHtml('<p style="color:red;font-weight:bold">x</p>')).toContain(
      'style="color:red;font-weight:bold"',
    );
  });

  it('escapes malformed tag-like text and comments', () => {
    const clean = sanitizeRichHtml('<!-- secret --><p>Hi</p><img src=x onerror=alert(1)');
    expect(clean).not.toContain('secret');
    expect(clean).not.toMatch(/<img\b/i);
    expect(clean).toContain('&lt;img src=x onerror=alert(1)');
    expect(clean).toContain('<p>Hi</p>');
  });

  it('keeps balanced closing tags and drops stray closers', () => {
    const clean = sanitizeRichHtml('<div><p>Hi</p></span></div>');
    expect(clean).toBe('<div><p>Hi</p></div>');
    const nested = sanitizeRichHtml('<div><span><b>Hi</div>there');
    expect(nested).toContain('</div>');
    expect(nested).not.toContain('</span>there');
  });

  it('drops raw text inside unclosed script tags', () => {
    const clean = sanitizeRichHtml('<p>ok</p><script>alert(1)<script>more');
    expect(clean).toBe('<p>ok</p>');
  });

  it('decodes entities for URL checks and re-escapes attribute values', () => {
    const clean = sanitizeRichHtml('<a href="https://example.com/?a=1&amp;b=2">x</a>');
    expect(clean).toContain('href="https://example.com/?a=1&amp;b=2"');
  });
});
