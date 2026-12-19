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

describe('dark preview color translation', () => {
  function renderStyled(style: string, body: Record<string, string> = {}): string {
    const editor = new Editor();
    editor.addRow(1);
    editor.addBlock('html');
    const block = editor.getState().design.rows[0]!.columns[0]!.blocks[0]!;
    editor.updateBlock(block.id, {
      content: `<p style="${style}">Sample</p>`,
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
    });
    if (Object.keys(body).length) editor.updateBody(body);
    return editor.exportHtml({ colorScheme: 'dark' });
  }

  it('recognizes hex and rgb color syntaxes, including alpha and percentages', () => {
    const html = renderStyled(
      [
        'color:#fff',
        'background-color:#def8',
        'border:1px solid #abcdef80',
        'border-top:1px solid rgb(90%, 95%, 100%)',
        'border-left:1px solid rgba(90%, 90%, 90%, 50%)',
        'outline:1px solid #fff',
        'font-family:Arial',
        'width:50%',
      ].join(';'),
    );
    expect(html).toContain('color:#fff');
    expect(html).not.toContain('background-color:#def8');
    expect(html).toMatch(/background-color:rgba\(/);
    expect(html).not.toContain('#abcdef80');
    expect(html).not.toContain('border-top:1px solid rgb(90%, 95%, 100%)');
    expect(html).toMatch(/border-left:1px solid rgba\(/);
    expect(html).toContain('outline:1px solid #334155');
    expect(html).toContain('font-family:Arial');
    expect(html).toContain('width:50%');
  });

  it('leaves malformed or transparent colors untouched', () => {
    const html = renderStyled(
      [
        'color:#12345',
        'background-color:rgba(0,0,0,0)',
        'border:1px solid #gggggg',
        'color:rgb(1, 2)',
        'background:transparent',
      ].join(';'),
    );
    expect(html).toContain('color:#12345');
    expect(html).toContain('background-color:rgba(0,0,0,0)');
    expect(html).toContain('border:1px solid #gggggg');
    expect(html).toContain('color:rgb(1, 2)');
    expect(html).toContain('background:transparent');
  });

  it('translates saturated, neutral and translucent colors for text, backgrounds and borders', () => {
    const saturatedDarkText = renderStyled('color:rgba(10, 60, 140, 0.6)');
    expect(saturatedDarkText).toMatch(/color:rgba\(/);
    const saturatedBlueText = renderStyled('color:#3b82f6');
    expect(saturatedBlueText).not.toContain('color:#3b82f6');
    const neutralDarkText = renderStyled('color:#0a0a0a');
    expect(neutralDarkText).toContain('color:#f8fafc');
    const neutralMidText = renderStyled('color:#808080');
    expect(neutralMidText).toContain('color:#cbd5e1');
    const translucentNeutralText = renderStyled('color:rgba(10,10,10,0.5)');
    expect(translucentNeutralText).toMatch(/color:rgba\(/);

    const saturatedLightBg = renderStyled('background-color:#f1f5f9');
    expect(saturatedLightBg).toContain('background-color:#1b2937');
    const neutralWhiteBg = renderStyled('background-color:#fff');
    expect(neutralWhiteBg).toContain('background-color:#111827');
    const neutralGrayBg = renderStyled('background-color:#dddddd');
    expect(neutralGrayBg).toContain('background-color:#1e293b');
    const translucentWhiteBg = renderStyled('background-color:rgba(255,255,255,0.5)');
    expect(translucentWhiteBg).toMatch(/background-color:rgba\(/);
    const darkBg = renderStyled('background-color:#111827');
    expect(darkBg).toContain('background-color:#111827');

    const alphaBorder = renderStyled('border:1px solid rgba(255,255,255,0.4)');
    expect(alphaBorder).toMatch(/border:1px solid rgba\(/);
    const lightBorder = renderStyled('border:1px solid #fff');
    expect(lightBorder).toContain('border:1px solid #334155');
    const darkBorder = renderStyled('border:1px solid #000');
    expect(darkBorder).toContain('border:1px solid #000');
    const shorthandBg = renderStyled('background:#f1f5f9');
    expect(shorthandBg).toContain('background:#1b2937');
  });
});
