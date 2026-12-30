import { useMessages } from '@mandor/i18n';
import {
    useSchemaChecker,
    type EditorOptions,
    type EditorReferences,
    type SuggestionsOf,
} from '@mandor/ui';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import { faultMarks } from '../lib/fault-marks.js';
import { modelIndex } from '../lib/model-index.js';
import { modelLent } from '../lib/model-lent.js';
import { modelReferences, type ReferenceWords } from '../lib/model-references.js';
import { modelSuggestions } from '../lib/model-suggestions.js';
import { openModel } from '../lib/open-model.js';
import { unusableIn } from '../lib/unusable-in.js';
import { modelsStore } from '../models-store.js';

/** Stable: an editor is rebuilt for each new way of opening. */
function open(name: string, aside: boolean): void {
    openModel(name, { aside });
}

function useReferenceWords(): ReferenceWords {
    const messages = useMessages('models');

    return useMemo(
        () => ({
            missing: (name) => messages('missingWarning', { name }),
            missingNote: messages('missingNote'),
            unusable: (name) => messages('unusableWarning', { name }),
        }),
        [messages],
    );
}

/**
 * The options of a schema editor, with the models it calls marked in it, what is wrong with it
 * said where it is written, and the models offered while one of their names is written. Until the
 * models of the workspace are listed no name is marked: one is not missing because it was not
 * read yet.
 */
export function useModelReferences(options: EditorOptions): EditorOptions {
    const messages = useMessages('models');
    const editorWords = useMessages('editor');
    const words = useReferenceWords();
    const nodes = useStore(modelsStore, (state) => state.nodes);
    const listed = useStore(modelsStore, (state) => state.listed);
    const schemas = useStore(modelsStore, (state) => state.schemas);
    const checked = useSchemaChecker();
    const references = useMemo((): EditorReferences | undefined => {
        if (!listed) {
            return undefined;
        }

        const models = modelIndex(nodes);
        // Nothing is said of the models before the checker is there to judge them.
        const unusable = unusableIn(checked ? schemas : null);

        return {
            onOpen: open,
            referencesOf: (text) => modelReferences(text, { models, unusableIn: unusable, words }),
        };
    }, [checked, listed, nodes, schemas, words]);

    const suggest = useMemo(
        (): SuggestionsOf => (text, offset) => modelSuggestions(modelIndex(nodes), text, offset),
        [nodes],
    );

    // It reads the models as it goes, so it stays one and what was opened stays open.
    const lent = useMemo(() => modelLent(messages, words), [messages, words]);
    const check = useMemo(
        () => faultMarks(editorWords, options.check),
        [editorWords, options.check],
    );

    return useMemo(
        () => ({ ...options, check, lent, references, suggest }),
        [check, options, lent, references, suggest],
    );
}
