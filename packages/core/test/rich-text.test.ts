import { describe, expect, it } from 'vitest';
import { applyTextFormat, linkTextHtml } from '../src/index.js';

describe('rich text helpers', () => {
  it('wraps inline formats', () => {
    expect(applyTextFormat('Hello', 'bold')).toBe('<strong>Hello</strong>');
    expect(applyTextFormat('<p>Hello</p>', 'italic')).toBe('<em><p>Hello</p></em>');
    expect(applyTextFormat('Hello', 'underline')).toBe('<u>Hello</u>');
    expect(applyTextFormat('Hello', 'strikethrough')).toBe('<s>Hello</s>');
    expect(applyTextFormat('Hello', 'superscript')).toBe('<sup>Hello</sup>');
    expect(applyTextFormat('Hello', 'subscript')).toBe('<sub>Hello</sub>');
  });

  it('replaces outer paragraph/heading wrappers for block formats', () => {
    expect(applyTextFormat('Hello', 'h1')).toBe('<h1>Hello</h1>');
    expect(applyTextFormat('<p style="margin:0">Hello</p>', 'h1')).toBe('<h1>Hello</h1>');
    expect(applyTextFormat('<h1>Hello</h1>', 'h2')).toBe('<h2>Hello</h2>');
    expect(applyTextFormat('<h2>Hello</h2>', 'paragraph')).toBe('<p>Hello</p>');
    expect(applyTextFormat('<p>First</p><p>Second</p>', 'h2')).toBe('<h2><p>First</p><p>Second</p></h2>');
  });

  it('trims surrounding whitespace before wrapping block formats', () => {
    expect(applyTextFormat('  <p>Hello</p>  ', 'h2')).toBe('<h2>Hello</h2>');
  });

  it('creates safe links and rejects dangerous or empty URLs', () => {
    expect(linkTextHtml('Click', 'https://example.com/?a=1&b=2')).toBe(
      '<a href="https://example.com/?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">Click</a>',
    );
    expect(linkTextHtml('Mail', 'mailto:hi@example.com')).toContain('href="mailto:hi@example.com"');
    expect(linkTextHtml('Tag', '{{cta_url}}')).toContain('href="{{cta_url}}"');
    expect(linkTextHtml('Click', '')).toBe('Click');
    expect(linkTextHtml('Click', '   ')).toBe('Click');
    expect(linkTextHtml('Click', 'javascript:alert(1)')).toBe('Click');
    expect(linkTextHtml('Click', 'java&#115;cript:alert(1)')).toBe('Click');
    expect(linkTextHtml('Click', 'data:text/html,<h1>x</h1>')).toBe('Click');
  });
});
