import type { editor, IDisposable } from 'monaco-editor/editor/editor.api.js';

/** What is asked of the find feature of the editor, which the package types nowhere. */
type FindContribution = editor.IEditorContribution & {
    getState: () => {
        readonly isRevealed: boolean;
        onFindReplaceStateChange: (heard: () => void) => IDisposable;
    };
};

export type FindWatch = IDisposable & {
    /** Whether the box of find is up: it looks only through what is written. */
    open: () => boolean;
};

export function watchFind(shown: editor.ICodeEditor, changed: () => void): FindWatch {
    const state = shown
        .getContribution<FindContribution>('editor.contrib.findController')
        ?.getState();
    const heard = state?.onFindReplaceStateChange(changed);

    return {
        dispose: () => {
            heard?.dispose();
        },
        open: () => state?.isRevealed === true,
    };
}
