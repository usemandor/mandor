import { editor } from 'monaco-editor/editor/editor.api.js';

/** What a menu opened at the pointer needs from the editor under it. */
export type EditorSurface = {
    readOnly: boolean;
    focus: () => void;
    /** Takes the cursor where the pointer is, unless it is over what is already selected. */
    moveCaretTo: (point: { x: number; y: number }) => void;
    selectAll: () => void;
};

/**
 * The editor an element of the page belongs to, if it belongs to one. The floating parts of the
 * editors hang from a node of their own, so none of them answers here.
 */
export function editorSurfaceAt(element: Element): EditorSurface | null {
    const shown = editor.getEditors().find((each) => each.getDomNode()?.contains(element) === true);

    if (shown === undefined) {
        return null;
    }

    return {
        readOnly: shown.getOption(editor.EditorOption.readOnly),
        focus: () => {
            shown.focus();
        },
        moveCaretTo: ({ x, y }) => {
            const position = shown.getTargetAtClientPoint(x, y)?.position;
            const selected = shown.getSelections()?.some((each) => {
                return (
                    position !== null && position !== undefined && each.containsPosition(position)
                );
            });

            if (position !== null && position !== undefined && selected !== true) {
                shown.setPosition(position);
            }
        },
        selectAll: () => {
            const model = shown.getModel();

            if (model !== null) {
                shown.setSelection(model.getFullModelRange());
            }
        },
    };
}
