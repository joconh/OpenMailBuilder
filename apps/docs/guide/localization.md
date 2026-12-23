# Localization and RTL

The editor ships complete, typed `EditorMessages` catalogs for English (`en`) and Spanish (`es`), plus a generated expanded pseudo-locale (`en-XA`) for catching truncation and layout issues. Set `config.localization.locale` to use a built-in catalog; `config.localization.dictionaries` supplies host-authored catalogs for other locales and `config.localization.messages` overrides individual keys for the active locale (English remains the fallback). `<EmailEditor>` mirrors the shell with `dir="rtl"` and `lang` from the locale, or force a direction with `config.localization.direction: 'rtl' | 'ltr'`.

```ts
import {
  EDITOR_MESSAGES,
  EDITOR_MESSAGES_EN,
  EDITOR_MESSAGES_ES,
  EDITOR_MESSAGES_PSEUDO,
  PSEUDO_LOCALE,
  createPseudoMessages,
  isRtlLocale,
  resolveEditorMessages,
  resolveEditorDirection,
} from '@openmailbuilder/core';

const editor = new Editor({
  config: {
    localization: {
      locale: 'fr',
      direction: 'ltr',
      dictionaries: { fr: { preview: 'Aperçu' } }, // partial: English fills the rest
      messages: { save: 'Enregistrer' },            // active-locale override
    },
  },
});

isRtlLocale('ar-EG'); // true
resolveEditorDirection({ locale: 'he' }); // 'rtl'
resolveEditorMessages({ locale: 'es' }); // { locale: 'es', messages: EDITOR_MESSAGES_ES }
```

`@openmailbuilder/vue` also exports catalog helpers `EDITOR_MESSAGES_KEY`, `useEditorMessages`, `formatMessage`, `localizedLinkTypeLabel`, `localizedConditionOperatorLabel` and `localizedSocialNetworkLabel` for custom chrome. `pnpm lint` runs `scripts/check-i18n.mjs`, which fails if any built-in catalog is missing/extra/empty on a key, a pseudo-locale entry lacks expansion markers, or a Vue/core source references an unknown `messages.<key>` / `messages.value.<key>`. The demo accepts `?locale=es`, `?locale=en-XA` or `?locale=ar` for manual and Playwright checks. Layout uses CSS logical properties so RTL mirrors spacing, borders, alignment and drawers, while phone inspect remains a bottom sheet.

Email content direction is independent of the editor shell: set `design.body.direction` (or the Design inspector's Text direction field) to `'ltr'`, `'rtl'` or `'auto'`, and optionally override it per text, button, menu, table or social block. Explicit `ltr`/`rtl` emits matching `dir` attributes and CSS and mirrors left/right alignment in RTL; `auto` emits `dir="auto"` and maps left/right alignment to CSS `start`/`end` without emitting `direction:auto`. Leaving direction unset preserves legacy output. Font families are sanitized before rendering so unsafe CSS falls back safely. All direction and typography labels are localized in the English/Spanish catalogs and can be overridden through host dictionaries.
