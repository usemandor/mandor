import type { editor, IDisposable } from 'monaco-editor/editor/editor.api.js';

import type { ViewMemory } from '../../lib/view-memory.js';
import type { EditorLent } from '../editor-lent.js';
import { newLentState } from './lent-draw.js';
import { paintLent } from './lent-refs.js';

export type FollowedLent = IDisposable & {
    /** The lent text of the document in view; built again only for another one. */
    show: (lent: EditorLent | undefined, key: string) => void;
};

/**
 * Keeps the lent text of one editor through every other change of its setup, so what was opened
 * stays open and nothing flickers. What is open lives with the tab.
 */
export function followLent(shown: editor.IStandaloneCodeEditor, memory: ViewMemory): FollowedLent {
    const held: { lent?: EditorLent | undefined; key?: string; painted?: IDisposable | null } = {};

    return {
        dispose: () => {
            held.painted?.dispose();
        },
        show: (lent, key) => {
            if (held.lent === lent && held.key === key) {
                return;
            }

            held.painted?.dispose();
            held.lent = lent;
            held.key = key;
            held.painted =
                lent === undefined
                    ? null
                    : paintLent(shown, lent, memory.read(`lent:${key}`, newLentState()));
        },
    };
}
