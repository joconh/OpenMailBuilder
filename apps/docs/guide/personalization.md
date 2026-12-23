# Merge tags and display conditions

## Merge tags

Write tags such as `{{first_name}}` in any text. Register the ones you want offered in the editor:

```ts
editor.setMergeTags(['first_name', 'plan']);
```

Exports keep tags as written, so your sending system can fill them in. Pass `mergeData` to fill them yourself:

```ts
const html = editor.exportHtml({ mergeData: { first_name: 'Ada', plan: 'pro' } });
```

## Display conditions

Rows, columns and blocks can carry a condition:

```ts
editor.updateBlock(blockId, { condition: { field: 'plan', operator: 'equals', value: 'pro' } });
```

Operators: `equals`, `notEquals`, `contains`, `notContains`, `startsWith`, `endsWith`, `gt`, `lt`, `exists`, `notExists`.

Conditions are applied only when `mergeData` is passed. Without it, everything is exported.

## Hiding by screen size

`hideOnDesktop` and `hideOnMobile` hide an element on one screen size using CSS in the exported email.
