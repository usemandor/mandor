import { editorPalette, watchEditorPalette } from './editor-theme-choice.js';
import { EDITOR_ROLES, type EditorPalette } from './editor-themes.js';

function paint(palette: EditorPalette): void {
    EDITOR_ROLES.forEach((role) => {
        document.documentElement.style.setProperty(`--code-${role}`, palette[role]);
    });
}

/**
 * Hands the style sheets the colours the editors wear, as `--code-<role>`, for the code they
 * colour themselves: the blocks of a rendered document. Hands back the way to take them off.
 */
export function followCodeColors(): () => void {
    const unwatch = watchEditorPalette(paint);

    paint(editorPalette());

    return () => {
        unwatch();
        EDITOR_ROLES.forEach((role) => {
            document.documentElement.style.removeProperty(`--code-${role}`);
        });
    };
}
