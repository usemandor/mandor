import { useEditorRuntime } from '../../hooks/useEditorRuntime.js';
import { TextSkeleton } from '../skeleton/TextSkeleton.js';

/**
 * The shape of a text, drawn where an editor is about to open while the editor and its type
 * load. The place keeps its form, and no editor is shown before it can measure the letters it
 * draws. Once both are in, the editor takes the place.
 */
export function EditorSkeleton() {
    const runtime = useEditorRuntime();

    if (runtime !== null) {
        return null;
    }

    return (
        <div aria-hidden="true" data-part="editor-skeleton">
            <TextSkeleton />
        </div>
    );
}
