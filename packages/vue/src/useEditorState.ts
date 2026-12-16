import { onScopeDispose, shallowRef, type ShallowRef } from 'vue';
import type { Editor, EditorState } from '@openmailbuilder/core';

export function useEditorState(editor: Editor): ShallowRef<EditorState> {
  const state = shallowRef(editor.getState());
  const unsubscribe = editor.subscribe((next) => {
    state.value = next;
  });
  onScopeDispose(unsubscribe);
  return state;
}
