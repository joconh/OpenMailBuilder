import { defineConfig } from 'vitepress';

const guide = [
  ['Getting started', '/guide/getting-started'],
  ['Theming and brand kit', '/guide/theming'],
  ['Custom tools', '/guide/custom-tools'],
  ['Adapters', '/guide/adapters'],
  ['Designs, templates and versions', '/guide/designs'],
  ['Media library', '/guide/media'],
  ['Merge tags and conditions', '/guide/personalization'],
  ['Export, import and sending', '/guide/export-import'],
  ['Block behaviour', '/guide/blocks'],
  ['Countdown in email', '/guide/countdown'],
  ['Localization and RTL', '/guide/localization'],
] as const;

export default defineConfig({
  title: 'OpenMailBuilder',
  description: 'An open-source email builder you can embed.',
  base: '/OpenMailBuilder/',
  // The demo and playground are a separate app copied into the site afterwards.
  ignoreDeadLinks: [/^\/demo\//],
  themeConfig: {
    nav: [
      { text: 'Guide', link: '/guide/getting-started' },
      { text: 'API', link: '/api/' },
      { text: 'Playground', link: '/demo/playground.html', target: '_self' },
      { text: 'Demo', link: '/demo/', target: '_self' },
    ],
    sidebar: [
      { text: 'Guide', items: guide.map(([text, link]) => ({ text, link })) },
      {
        text: 'Reference',
        items: [
          { text: 'EmailEditor', link: '/components/email-editor' },
          { text: 'API', link: '/api/' },
          { text: 'Architecture', link: '/architecture' },
          { text: 'Contributing', link: '/contributing' },
        ],
      },
    ],
    socialLinks: [{ icon: 'github', link: 'https://github.com/joconh/OpenMailBuilder' }],
    search: { provider: 'local' },
  },
});
