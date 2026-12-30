import { useMessages } from '@mandor/i18n';
import type { EditorOptions, EditorReferences, SuggestionsOf } from '@mandor/ui';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import { modelIndex } from '../lib/model-index.js';
import { modelLent } from '../lib/model-lent.js';
import { modelReferences } from '../lib/model-references.js';
import { modelSuggestions } from '../lib/model-suggestions.js';
import { openModel } from '../lib/open-model.js';
import { modelsStore } from '../models-store.js';

/** Stable: an editor is rebuilt for each new way of opening. */
function open(name: string, aside: boolean): void {
    openModel(name, { aside });
}

/**
 * The options of a schema editor, with the models it calls marked in it and offered while one of
 * their names is written. Until the models of the workspace are listed nothing is marked: a name
 * is not missing because it was not read yet.
 */
export function useModelReferences(options: EditorOptions): EditorOptions {
    const messages = useMessages('models');
    const nodes = useStore(modelsStore, (state) => state.nodes);
    const listed = useStore(modelsStore, (state) => state.listed);
    const references = useMemo((): EditorReferences | undefined => {
        if (!listed) {
            return undefined;
        }

        const missing = {
            note: messages('missingNote'),
            warning: (name: string) => messages('missingWarning', { name }),
        };

        return {
            onOpen: open,
            referencesOf: (text) => modelReferences(text, modelIndex(nodes), missing),
        };
    }, [listed, messages, nodes]);

    const suggest = useMemo(
        (): SuggestionsOf => (text, offset) => modelSuggestions(modelIndex(nodes), text, offset),
        [nodes],
    );

    // It reads the models as it goes, so it stays one and what was opened stays open.
    const lent = useMemo(
        () =>
            modelLent(messages, {
                note: messages('missingNote'),
                warning: (name) => messages('missingWarning', { name }),
            }),
        [messages],
    );

    return useMemo(
        () => ({ ...options, lent, references, suggest }),
        [options, lent, references, suggest],
    );
}
