import { describe, expect, it, vi } from 'vitest';
import { Editor, type TestEmailMessage } from '../src/index.js';

function setupEditor(sendTestPort?: { send: (message: TestEmailMessage) => Promise<void> }) {
  let n = 0;
  const editor = new Editor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    sendTestPort,
  });
  editor.addRow(1);
  editor.addBlock('text');
  const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
  editor.updateBlock(block.id, {
    content: '<p>Hello {{first_name}}</p>',
    color: '#1e293b',
  });
  editor.updateBody({ backgroundColor: '#ffffff', textColor: '#1e293b' });
  editor.setMergeTags(['first_name']);
  return { editor, blockId: block.id };
}

describe('dark preview rendering', () => {
  it('leaves exported HTML unchanged unless the dark preview color scheme is requested', () => {
    const { editor } = setupEditor();
    const light = editor.exportHtml();
    const explicitLight = editor.exportHtml({ colorScheme: 'light' });
    const dark = editor.exportHtml({ colorScheme: 'dark' });
    expect(explicitLight).toBe(light);
    expect(light).toContain('background-color:#ffffff');
    expect(light).toContain('color:#1e293b');
    expect(dark).not.toBe(light);
    expect(dark).toContain('background-color:#111827');
    expect(dark).not.toContain('background-color:#ffffff');
    expect(dark).not.toContain('color:#1e293b');
    expect(dark).toContain('<!DOCTYPE html>');
  });

  it('preserves media URLs and merge tags while translating colors', () => {
    const { editor, blockId } = setupEditor();
    editor.addBlock('image');
    const image = editor.getState().design.rows[0]!.columns[0]!.blocks[1]!;
    editor.updateBlock(image.id, { src: 'https://example.com/photo.png', alt: 'Photo' });
    const dark = editor.exportHtml({ colorScheme: 'dark', mergeData: { first_name: 'Ada' } });
    expect(dark).toContain('https://example.com/photo.png');
    expect(dark).toContain('Hello Ada');
    expect(dark).not.toContain('{{first_name}}');
    expect(editor.getState().design.rows[0]!.columns[0]!.blocks[0]!.id).toBe(blockId);
  });
});

describe('send test port', () => {
  it('sends rendered HTML, plain text, subject and a design snapshot through the port', async () => {
    const sent: TestEmailMessage[] = [];
    const send = vi.fn(async (message: TestEmailMessage) => {
      sent.push(message);
    });
    const { editor } = setupEditor({ send });
    expect(editor.hasSendTestPort()).toBe(true);
    editor.setDesignName('Spring launch');
    await editor.sendTestEmail('  ada@example.com ', { mergeData: { first_name: 'Ada' } });
    expect(send).toHaveBeenCalledTimes(1);
    const message = sent[0]!;
    expect(message.to).toBe('ada@example.com');
    expect(message.subject).toBe('Spring launch');
    expect(message.html).toContain('Hello Ada');
    expect(message.html).toContain('<!DOCTYPE html>');
    expect(message.text).toContain('Hello Ada');
    expect(message.design.name).toBe('Spring launch');
    expect(message.design.mergeTags).toEqual(['first_name']);

    message.design.name = 'Mutated';
    expect(editor.getState().design.name).toBe('Spring launch');
  });

  it('rejects missing ports and invalid recipient addresses', async () => {
    const { editor } = setupEditor();
    expect(editor.hasSendTestPort()).toBe(false);
    await expect(editor.sendTestEmail('ada@example.com')).rejects.toThrow('No send test port configured');

    const send = vi.fn(async () => {});
    const withPort = setupEditor({ send }).editor;
    await expect(withPort.sendTestEmail('')).rejects.toThrow('Enter a valid email address');
    await expect(withPort.sendTestEmail('not-an-email')).rejects.toThrow('Enter a valid email address');
    expect(send).not.toHaveBeenCalled();
  });
});
