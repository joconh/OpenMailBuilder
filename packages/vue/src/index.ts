import './style.css';

export { default as EmailEditor } from './components/EmailEditor.vue';
export { default as EmailCanvas } from './components/EmailCanvas.vue';
export { default as BlocksPanel } from './components/BlocksPanel.vue';
export { default as PropertiesPanel } from './components/PropertiesPanel.vue';
export { default as ConfirmDialog } from './components/ConfirmDialog.vue';
export { default as CodeViewer } from './components/CodeViewer.vue';
export { default as MediaLibraryDialog } from './components/MediaLibraryDialog.vue';
export { default as ColorField } from './components/ColorField.vue';
export { default as BackgroundEditor } from './components/BackgroundEditor.vue';
export { default as LinkEditor } from './components/LinkEditor.vue';
export { default as InspectorSection } from './components/InspectorSection.vue';
export { default as InlineTextToolbar } from './components/InlineTextToolbar.vue';
export { createBrowserEditor } from './createBrowserEditor.js';
export { useEditorState } from './useEditorState.js';
export {
  EDITOR_MESSAGES_KEY,
  formatMessage,
  localizedConditionOperatorLabel,
  localizedLinkTypeLabel,
  localizedSocialNetworkLabel,
  useEditorMessages,
} from './messages.js';
export { backgroundLayerStyle, previewBackgroundStyle, withBackground } from './background.js';
export { designHasWork } from './confirm.js';
export type { ConfirmActionHandler, ConfirmActionRequest } from './confirm.js';
export type { AutosaveState, AutosaveStatus } from './autosave.js';
export type { DragPayload } from './drag.js';
export type { CustomToolDefinition, EditorOptions, EditorState } from '@openmailbuilder/core';
export * from '@openmailbuilder/core';
export * from '@openmailbuilder/dom';
