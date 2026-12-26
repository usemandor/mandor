import type { editor } from 'monaco-editor/editor/editor.api.js';

import type { ViewMemory } from '../../lib/view-memory.js';
import { releaseModel, retainModel, type EditorDocument } from './shared-models.js';

/** Where a view stood as its tab left the screen, and whether coming back to it is a return. */
type Left = { hidden: boolean; state: editor.IEditorViewState | null } | null;

type Viewed = Pick<editor.IEditor, 'restoreViewState' | 'saveViewState'>;

/** Only a view leaving with its tab is to be found again: one replaced inside it starts over. */
export function rememberView(shown: Viewed, memory: ViewMemory, key: string): void {
    const left: Left = memory.leaving
        ? { hidden: memory.hidden, state: shown.saveViewState() }
        : null;

    memory.write(`view:${key}`, left);
}

/** Puts the view where it was left; `true` when the reader is returning to it. */
export function restoreView(shown: Viewed, memory: ViewMemory, key: string): boolean {
    const left = memory.read<Left>(`view:${key}`, null);

    if (left === null) {
        return false;
    }

    shown.restoreViewState(left.state);

    return left.hidden;
}

/** A text's history is the document's: whatever was written outlives the view, to the tab's end. */
function isWritten(model: editor.ITextModel): boolean {
    return model.canUndo() || model.canRedo();
}

/** Holds a shared document for the tab that wrote in it, so its undo is there on return. */
export function keepWritten(
    model: editor.ITextModel,
    memory: ViewMemory,
    document: EditorDocument,
): void {
    if (!isWritten(model)) {
        return;
    }

    memory.hold(`document:${document.key}`, () => {
        retainModel(document);

        return () => {
            releaseModel(document.key);
        };
    });
}

/** The document a tab kept of its own under a key, such as the result of a diff; none the first time. */
export function keptDocument(memory: ViewMemory, key: string): editor.ITextModel | null {
    return memory.read<editor.ITextModel | null>(`own:${key}`, null);
}

/** Lets go of a document nobody shares: the tab keeps it when it was written, or it goes now. */
export function leaveDocument(model: editor.ITextModel, memory: ViewMemory, key: string): void {
    if (!isWritten(model)) {
        model.dispose();

        return;
    }

    memory.write(`own:${key}`, model);
    memory.hold(`own:${key}`, () => () => {
        model.dispose();
    });
}
