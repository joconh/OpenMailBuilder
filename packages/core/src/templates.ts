import {
  addBlock,
  addRow,
  createBlock,
  createEmptyDesign,
  createRow,
  setMergeTags,
  updateBlock,
  updateBody,
} from './design.js';
import type { Design, Template } from './types.js';

function welcomeTemplate(): Design {
  let design = createEmptyDesign();
  design = updateBody(design, { backgroundColor: '#f1f5f9' });
  design = setMergeTags(design, ['first_name', 'company', 'unsubscribe_url']);
  design = addRow(design, createRow('tpl-welcome-row-1', 1, ['tpl-welcome-r1-c1']));
  design = addBlock(
    design,
    { rowId: 'tpl-welcome-row-1', columnId: 'tpl-welcome-r1-c1' },
    { ...createBlock('image', 'tpl-welcome-logo'), src: 'https://placehold.co/160x48/0f766e/ffffff?text=ACME', alt: 'ACME logo', width: 30, align: 'center' },
  );
  design = addBlock(
    design,
    { rowId: 'tpl-welcome-row-1', columnId: 'tpl-welcome-r1-c1' },
    {
      ...createBlock('text', 'tpl-welcome-title'),
      content: '<h1 style="margin:0 0 12px;font-size:32px;line-height:1.2;">Welcome, {{first_name}} 👋</h1>',
      fontSize: 18,
      align: 'center',
    },
  );
  design = addBlock(
    design,
    { rowId: 'tpl-welcome-row-1', columnId: 'tpl-welcome-r1-c1' },
    {
      ...createBlock('text', 'tpl-welcome-body'),
      content:
        '<p style="margin:0 0 16px;">Thanks for joining {{company}}. Here is everything you need to get started.</p>',
      align: 'center',
    },
  );
  design = addBlock(
    design,
    { rowId: 'tpl-welcome-row-1', columnId: 'tpl-welcome-r1-c1' },
    { ...createBlock('button', 'tpl-welcome-cta'), text: 'Get started', href: 'https://example.com/start', align: 'center' },
  );
  design = addRow(design, createRow('tpl-welcome-row-2', 1, ['tpl-welcome-r2-c1']));
  design = addBlock(
    design,
    { rowId: 'tpl-welcome-row-2', columnId: 'tpl-welcome-r2-c1' },
    {
      ...createBlock('text', 'tpl-welcome-footer'),
      content:
        '<p style="margin:0;font-size:12px;color:#64748b;text-align:center;">You received this because you signed up. <a href="{{unsubscribe_url}}" style="color:#64748b;">Unsubscribe</a></p>',
      fontSize: 12,
      lineHeight: 18,
      align: 'center',
    },
  );
  design.name = 'Welcome email';
  return design;
}

function launchTemplate(): Design {
  let design = createEmptyDesign();
  design = setMergeTags(design, ['first_name', 'unsubscribe_url']);
  design = addRow(design, createRow('tpl-launch-row-1', 1, ['tpl-launch-r1-c1']));
  design = addBlock(
    design,
    { rowId: 'tpl-launch-row-1', columnId: 'tpl-launch-r1-c1' },
    {
      ...createBlock('text', 'tpl-launch-heading'),
      content: '<h1 style="margin:0;font-size:30px;line-height:1.2;">Something new just landed</h1>',
      align: 'center',
    },
  );
  design = addBlock(
    design,
    { rowId: 'tpl-launch-row-1', columnId: 'tpl-launch-r1-c1' },
    {
      ...createBlock('image', 'tpl-launch-image'),
      src: 'https://placehold.co/600x280/0f766e/ffffff?text=New+release',
      alt: 'Product preview',
    },
  );
  design = addBlock(
    design,
    { rowId: 'tpl-launch-row-1', columnId: 'tpl-launch-r1-c1' },
    {
      ...createBlock('text', 'tpl-launch-copy'),
      content: '<p style="margin:0;">Hi {{first_name}}, meet the fastest way to build beautiful emails.</p>',
      align: 'center',
    },
  );
  design = addBlock(
    design,
    { rowId: 'tpl-launch-row-1', columnId: 'tpl-launch-r1-c1' },
    { ...createBlock('button', 'tpl-launch-cta'), text: 'See what is new', href: 'https://example.com', align: 'center' },
  );
  design = addBlock(
    design,
    { rowId: 'tpl-launch-row-1', columnId: 'tpl-launch-r1-c1' },
    { ...createBlock('divider', 'tpl-launch-divider') },
  );
  design = addBlock(
    design,
    { rowId: 'tpl-launch-row-1', columnId: 'tpl-launch-r1-c1' },
    {
      ...createBlock('text', 'tpl-launch-footer'),
      content: '<p style="margin:0;font-size:12px;color:#64748b;text-align:center;"><a href="{{unsubscribe_url}}" style="color:#64748b;">Unsubscribe</a></p>',
      fontSize: 12,
      lineHeight: 18,
      align: 'center',
    },
  );
  design.name = 'Product launch';
  return design;
}

function newsletterTemplate(): Design {
  let design = createEmptyDesign();
  design = addRow(design, createRow('tpl-news-row-1', 1, ['tpl-news-r1-c1']));
  design = addBlock(
    design,
    { rowId: 'tpl-news-row-1', columnId: 'tpl-news-r1-c1' },
    {
      ...createBlock('text', 'tpl-news-heading'),
      content: '<h1 style="margin:0;font-size:28px;line-height:1.2;">Monthly newsletter</h1>',
      align: 'left',
    },
  );
  design = addRow(design, createRow('tpl-news-row-2', 2, ['tpl-news-r2-c1', 'tpl-news-r2-c2']));
  design = addBlock(
    design,
    { rowId: 'tpl-news-row-2', columnId: 'tpl-news-r2-c1' },
    { ...createBlock('image', 'tpl-news-image'), alt: 'Story' },
  );
  design = addBlock(
    design,
    { rowId: 'tpl-news-row-2', columnId: 'tpl-news-r2-c2' },
    {
      ...createBlock('text', 'tpl-news-story'),
      content:
        '<h2 style="margin:0 0 8px;font-size:20px;">Top story</h2><p style="margin:0 0 12px;">Share your latest update, link to an article and keep it short.</p>',
    },
  );
  design = addBlock(
    design,
    { rowId: 'tpl-news-row-2', columnId: 'tpl-news-r2-c2' },
    { ...createBlock('button', 'tpl-news-cta'), text: 'Read more', href: 'https://example.com' },
  );
  design.name = 'Newsletter';
  return design;
}

export const STARTER_TEMPLATES: Template[] = [
  {
    id: 'starter-welcome',
    name: 'Welcome email',
    description: 'Warm onboarding email with a single call to action.',
    design: welcomeTemplate(),
    builtIn: true,
  },
  {
    id: 'starter-launch',
    name: 'Product launch',
    description: 'Announce a release with a hero image and CTA.',
    design: launchTemplate(),
    builtIn: true,
  },
  {
    id: 'starter-newsletter',
    name: 'Newsletter',
    description: 'Two-column editorial layout.',
    design: newsletterTemplate(),
    builtIn: true,
  },
];

export function cloneStarterTemplates(): Template[] {
  return structuredClone(STARTER_TEMPLATES);
}
