import { nextTick } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';
import * as text from '../src/textEditing.js';

type Selection_ = [start: number, end: number] | null;

let root: HTMLElement;
let patches: Array<Record<string, unknown>>;

/** Start a session on `html` and select the characters between two offsets. */
function open(html: string, selection: Selection_ = null) {
  root?.remove();
  text.unregisterTextSession('b1');
  window.getSelection()?.removeAllRanges();
  root = document.createElement('div');
  root.innerHTML = html;
  document.body.appendChild(root);
  patches = [];
  text.registerTextSession({
    blockId: 'b1',
    element: root,
    editing: () => true,
    updateContent: (next) => {
      root.innerHTML = next;
    },
    updateBlock: (patch) => patches.push(patch),
    getDefaults: () => ({ fontSize: 16, color: '#000000', align: 'left' }),
  });
  if (selection) select(...selection);
}

function select(start: number, end: number) {
  const walker = document.createTreeWalker(root, 4);
  const point = (target: number): [Node, number] => {
    walker.currentNode = root;
    let seen = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const length = node.textContent!.length;
      if (target < seen + length || (target === seen + length && target === end)) return [node, target - seen];
      seen += length;
    }
    return [root, root.childNodes.length];
  };
  const range = document.createRange();
  range.setStart(...point(start));
  range.setEnd(...point(end));
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
  text.syncTextSelectionFromDom();
}

afterEach(() => {
  text.unregisterTextSession('b1');
  root?.remove();
});

const FIXTURES = {
  plain: '<p>Hello brave world</p>',
  marked: '<p><strong>Hello</strong> <em>brave</em> <u>world</u></p>',
  nested: '<p><strong><em><a href="https://a.test">Hello brave</a></em></strong> world</p>',
  styled: '<p style="text-align: center"><span style="color: #ff0000; font-size: 20px; background-color: #00ff00">Hello brave</span> world</p>',
  legacy: '<p><b>Hello</b> <i>brave</i> <strike>world</strike></p>',
  list: '<ul><li>Hello brave</li><li>world</li></ul>',
  blocks: '<h2>Hello</h2><p> brave</p><div> world</div>',
  bare: 'Hello <br>brave world',
  scripts: '<p><sup>Hello</sup> <sub>brave</sub> <s>world</s></p>',
};
const SELECTIONS: Record<string, Selection_> = {
  none: null,
  caret: [3, 3],
  word: [2, 8],
  whole: [0, 17],
  tail: [12, 17],
};
const FORMATS = [
  'bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript',
  'h1', 'h3', 'paragraph',
] as const;
const COMMANDS: Record<string, () => unknown> = {
  color: () => text.applyTextColorCommand('#123456'),
  highlight: () => text.applyTextBackgroundColorCommand('#abcdef'),
  size: () => text.applyTextFontSizeCommand(22),
  align: () => text.applyTextAlignCommand('right'),
  bullets: () => text.applyTextListCommand('ul'),
  numbers: () => text.applyTextListCommand('ol'),
  link: () => text.applyTextLinkCommand('https://b.test'),
  unlink: () => text.removeTextLinkCommand(),
  clear: () => text.applyClearFormattingCommand(),
  ...Object.fromEntries(FORMATS.map((format) => [format, () => text.applyTextFormatCommand(format)])),
};

/** The visible words, ignoring how they are split into elements. */
const words = () => root.textContent!.replace(/\s+/g, '');

describe.each(Object.entries(FIXTURES))('text commands on %s content', (_name, html) => {
  it.each(Object.entries(SELECTIONS))('keep the words with %s selected', async (_label, selection) => {
    for (const [command, run] of Object.entries(COMMANDS)) {
      open(html, selection);
      const before = words();
      // A second run exercises undoing the first.
      run();
      await nextTick();
      run();
      await nextTick();
      expect(words(), command).toBe(before);
      expect(root.innerHTML, command).not.toMatch(/<script|onerror|javascript:/i);
    }
  });

  it('inserts a merge tag without losing other words', async () => {
    for (const selection of Object.values(SELECTIONS)) {
      open(html, selection);
      expect(text.insertTextSnippetCommand('{{name}}')).toBe(true);
      await nextTick();
      expect(root.textContent).toContain('{{name}}');
    }
  });
});

describe('format state', () => {
  it.each(['bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript'] as const)(
    'turns %s on and off for the selection',
    async (format) => {
      open(FIXTURES.plain, [6, 11]);
      text.applyTextFormatCommand(format);
      await nextTick();
      await nextTick();
      text.syncTextSelectionFromDom();
      expect(text.textFormatState[format]).toBe(true);
      text.applyTextFormatCommand(format);
      await nextTick();
      await nextTick();
      text.syncTextSelectionFromDom();
      expect(text.textFormatState[format]).toBe(false);
    },
  );

  it('reports the styles under the selection', () => {
    open(FIXTURES.styled, [2, 4]);
    expect(text.textFormatState).toMatchObject({ align: 'center', fontSize: 20 });
    open(FIXTURES.list, [2, 4]);
    expect(text.textFormatState.list).toBe('ul');
    open('<h3>Title</h3>', [1, 2]);
    expect(text.textFormatState.blockType).toBe('h3');
    text.clearTextSelection();
    expect(text.textFormatState.blockType).toBe('p');
  });

  it('applies whole-selection colour, size and alignment to the block', () => {
    open(FIXTURES.plain);
    text.applyTextColorCommand('#123456');
    text.applyTextFontSizeCommand(22);
    text.applyTextAlignCommand('right');
    text.applyTextDirectionCommand('rtl');
    expect(patches).toEqual([{ color: '#123456' }, { fontSize: 22 }, { align: 'right' }, { direction: 'rtl' }]);
    expect(text.applyTextFontSizeCommand(0)).toBe(false);
  });
});

describe('links', () => {
  it('reads, edits and removes the link under the caret', async () => {
    open(FIXTURES.nested, [2, 4]);
    expect(text.currentTextLink()).toMatchObject({ href: 'https://a.test' });
    expect(text.applyTextLinkCommand('https://c.test', '_self', true)).toBe(true);
    await nextTick();
    await nextTick();
    expect(text.currentTextLink()).toEqual({ href: 'https://c.test', target: '_self', noFollow: true });
    expect(text.removeTextLinkCommand()).toBe(true);
    expect(root.querySelector('a')).toBeNull();
    expect(text.currentTextLink()).toBeNull();
  });

  it('refuses unsafe addresses', () => {
    open(FIXTURES.plain, [0, 5]);
    expect(text.applyTextLinkCommand('javascript:alert(1)')).toBe(false);
  });
});

describe('without a session', () => {
  it('does nothing', () => {
    text.unregisterTextSession('b1');
    for (const run of Object.values(COMMANDS)) expect(run()).toBe(false);
    expect(text.insertTextSnippetCommand('x')).toBe(false);
    expect(text.currentTextLink()).toBeNull();
    expect(text.applyTextDirectionCommand('ltr')).toBe(false);
    text.syncTextSelectionFromDom();
    text.setTextSessionEditing('b1', true);
    text.clearTextSelection('other');
    text.refreshTextFormatState();
    expect(text.textFormatState.bold).toBe(false);
  });

  it('cleans pasted formatting', () => {
    const cleaned = text.clearTextFormattingHtml('<h2><b>Big</b></h2><ul><li><p>one</p></li></ul><p style="color:red"><i>two</i></p>');
    expect(cleaned).not.toMatch(/<b>|<i>|style=|<h2/);
    expect(cleaned.replace(/<[^>]+>/g, '')).toContain('Big');
  });
});
