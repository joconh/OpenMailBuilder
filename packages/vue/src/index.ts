import './style.css';

export { default as EmailEditor } from './components/EmailEditor.vue';
export { default as EmailCanvas } from './components/EmailCanvas.vue';
export { default as BlocksPanel } from './components/BlocksPanel.vue';
export { default as PropertiesPanel } from './components/PropertiesPanel.vue';
export { createBrowserEditor } from './createBrowserEditor.js';
export { useEditorState } from './useEditorState.js';
export { designHasWork } from './confirm.js';
export type { ConfirmActionHandler, ConfirmActionRequest } from './confirm.js';
export type { AutosaveState, AutosaveStatus } from './autosave.js';
export type { DragPayload } from './drag.js';
export type { CustomToolDefinition, EditorOptions, EditorState } from '@openmailbuilder/core';
export * from '@openmailbuilder/core';
export * from '@openmailbuilder/dom';
