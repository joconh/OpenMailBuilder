# Custom tools

```ts
import type { CustomToolDefinition } from '@openmailbuilder/vue';

const promoCode: CustomToolDefinition = {
  name: 'promo', // block type becomes `custom:promo`
  label: 'Promo code',
  icon: 'sparkles',
  supportedDisplayModes: ['email', 'web'], // omit to support every mode
  groups: [
    {
      title: 'Content',
      fields: [
        { key: 'code', label: 'Promo code', type: 'text', defaultValue: 'SAVE10', required: true },
        { key: 'highlight', label: 'Highlight', type: 'boolean', defaultValue: true },
      ],
    },
  ],
  create: (id) => ({
    id,
    type: 'custom',
    name: 'promo',
    label: 'Promo code',
    html: '<div class="promo">SAVE10</div>',
    data: {},
  }),
  render: (block) => `<div class="promo">${String(block.data.code)}</div>`,
  validator: (block) =>
    String(block.data.code).length > 12
      ? [{ code: 'promo-too-long', severity: 'warning', message: 'Promo code is long' }]
      : null,
};
```

The properties panel renders groups sorted by `position` (with collapsible groups), applies field `defaultValue`s when a block is inserted, validates types/required/min/max/options in the audit pipeline and runs the tool `validator`. Pass `displayMode: 'email' | 'web'` to `Editor` (or `exportHtml`/`exportText`/`audit`) to hide and audit unsupported custom blocks. The palette only lists tools that support the editor's display mode.
