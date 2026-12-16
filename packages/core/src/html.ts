import { decodeHtmlEntities } from './entities.js';

export function htmlToPlainText(html: string): string {
  let text = html;
  text = text.replace(/<\s*br\s*\/?\s*>/gi, '\n');
  text = text.replace(/<\s*li\b[^>]*>/gi, '- ');
  text = text.replace(/<\s*\/\s*(?:p|div|h[1-6]|li|ul|ol|table|tr|blockquote|section|article|header|footer)\s*>/gi, '\n');
  text = text.replace(/<\s*(?:p|div|h[1-6]|ul|ol|table|tr|blockquote|section|article|header|footer)\b[^>]*>/gi, '\n');
  text = text.replace(/<\s*\/\s*td\s*>/gi, ' ');
  text = text.replace(/<[^>]*>/g, '');
  text = decodeHtmlEntities(text);
  text = text
    .split('\n')
    .map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim())
    .join('\n');
  text = text.replace(/\n{3,}/g, '\n\n');
  return text.trim();
}
