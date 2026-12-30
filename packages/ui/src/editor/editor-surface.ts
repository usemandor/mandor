import { loadedEditorRuntime } from './editor-runtime.js';
import type { EditorSurface } from './monaco/editor-surface.js';

export type { EditorSurface };

/** The editor under an element; an editor on screen means the runtime has arrived. */
export function editorSurfaceAt(element: Element): EditorSurface | null {
    return loadedEditorRuntime()?.editorSurfaceAt(element) ?? null;
}
