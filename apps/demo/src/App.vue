<script setup lang="ts">
import { onMounted } from 'vue';
import {
  EmailEditor,
  createBrowserEditor,
  type CustomToolDefinition,
} from '@openmailbuilder/vue';
import '@openmailbuilder/vue/style.css';

const requestedLocale =
  typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('locale')?.trim()
    : '';
// The dev server has no deployed logos to point at, so it serves its own.
const assetBaseUrl = import.meta.env.DEV
  ? new URL(`${import.meta.env.BASE_URL}brand/`, window.location.origin).href
  : undefined;
const editor = createBrowserEditor({
  config: {
    assetBaseUrl,
    // Optional: see the countdown guide for the example timer server.
    countdownImageUrl: import.meta.env.VITE_COUNTDOWN_IMAGE_URL,
    ...(requestedLocale ? { localization: { locale: requestedLocale } } : {}),
  },
});

const customTools: CustomToolDefinition[] = [
  {
    name: 'promo',
    label: 'Promo code',
    icon: 'sparkles',
    create: (id) => ({
      id,
      type: 'custom',
      name: 'promo',
      label: 'Promo code',
      html: '<div style="padding:14px 16px;border:2px dashed #0f766e;border-radius:10px;text-align:center;font-family:Arial,sans-serif;"><strong style="display:block;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#0f766e;">Use code</strong><span style="font-size:26px;font-weight:800;color:#0f172a;">SAVE10</span></div>',
      data: { code: 'SAVE10' },
    }),
    render: (block) =>
      `<div style="padding:14px 16px;border:2px dashed #0f766e;border-radius:10px;text-align:center;font-family:Arial,sans-serif;"><strong style="display:block;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#0f766e;">Use code</strong><span style="font-size:26px;font-weight:800;color:#0f172a;">${String(block.data.code ?? '')}</span></div>`,
  },
];

onMounted(async () => {
  const hasSaved = typeof localStorage !== 'undefined' && localStorage.getItem('openmailbuilder:design');
  try {
    await editor.loadDesign();
  } catch {
    // Ignore a corrupt saved design and start fresh.
  }
  if (!hasSaved && editor.getState().design.rows.length === 0) {
    await editor.loadTemplate('starter-welcome');
  }
  if (editor.getState().design.rows.length > 0) {
    editor.select({ kind: 'design' });
  }
});
</script>

<template>
  <div class="demo-shell">
    <EmailEditor :editor="editor" :custom-tools="customTools" />
    <a
      class="demo-github"
      href="https://github.com/joconh/OpenMailBuilder"
      target="_blank"
      rel="noopener noreferrer"
    >
      Open source on GitHub
    </a>
  </div>
</template>
