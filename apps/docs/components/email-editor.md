# EmailEditor

```vue
<EmailEditor :editor="editor" />
```

## Props

| Prop | Type | Default | Purpose |
| --- | --- | --- | --- |
| `editor` | `Editor` | `createBrowserEditor()` | The editor to display |
| `customTools` | `CustomToolDefinition[]` | — | [Custom blocks](../guide/custom-tools) to register |
| `brand` | `boolean` | `true` | Show the brand name; `config.branding.showBrand` wins |
| `autosave` | `boolean` | `true` | Save changes automatically |
| `autosaveDelay` | `number` | `800` | Delay in milliseconds |
| `confirmAction` | `(request) => boolean \| Promise<boolean>` | built-in dialog | Asked before content is replaced |
| `closeOnBackdrop` | `boolean` | `true` | Close dialogs on backdrop click |

## Events

| Event | Payload |
| --- | --- |
| `ready` | the `Editor` |
| `autosave-change` | `{ state, error }` |

## Slots

`topbar`, `sidebar-left`, `sidebar-right` and `custom-inspector` (`{ block, editor, updateData }`).

User-initiated replacements (New, template Use, version Restore, JSON Import) ask for confirmation when the design has content and can be undone. Programmatic `editor.setDesign()` resets history.

## Composable chrome

`<EmailEditor>` is the batteries-included shell. Hosts that own their toolbar or panels can replace `topbar`, `sidebar-left`, and `sidebar-right` with scoped slots while keeping editor state, persistence, dialogs, and modal flows:

```vue
<EmailEditor :editor="editor" autosave>
  <template #topbar="{ actions, messages, design }">
    <header>
      <strong>{{ design.name }}</strong>
      <button @click="actions.openModal('preview')">{{ messages.preview }}</button>
      <button @click="actions.save()">{{ messages.save }}</button>
    </header>
  </template>
  <template #sidebar-right="{ editor, state }">
    <PropertiesPanel :editor="editor" :state="state" />
  </template>
</EmailEditor>
```

The topbar slot receives `{ editor, state, config, messages, actions, design, autosaveState, autosaveError, dirty }`. Sidebar slots receive `{ editor, state, messages }` plus `drawerOpen`, `toggleDrawer`, and `closeDrawer`. `EmailCanvas`, `BlocksPanel`, `PropertiesPanel`, `ColorField`, `LinkEditor`, `InlineTextToolbar`, `ConfirmDialog`, `CodeViewer`, `InspectorSection`, `MediaLibraryDialog`, `useEditorState`, and `createBrowserEditor` are exported for fully custom layouts.
