import type { useMessages } from '@mandor/i18n';
import { fireAndForget, shellStore } from '@mandor/shell';
import type { EditorLent } from '@mandor/ui';

import { modelsStore } from '../models-store.js';
import { loadModelSchemas } from './load-model-schemas.js';
import { modelIndex } from './model-index.js';
import { modelReferences, type ReferenceWords } from './model-references.js';
import { openModel } from './open-model.js';
import { unusableIn } from './unusable-in.js';

type Messages = ReturnType<typeof useMessages<'models'>>;

/** The schema of a model of the open workspace, asked for the first time one is shown. */
function textOf(name: string): string | undefined {
    const workspaceId = shellStore.getState().activeWorkspaceId;
    const { schemas, schemasOf } = modelsStore.getState();

    if (workspaceId === null) {
        return undefined;
    }

    if (schemasOf !== workspaceId) {
        // Asking writes the store, which would draw from inside a draw.
        queueMicrotask(() => {
            fireAndForget(loadModelSchemas(workspaceId));
        });

        return undefined;
    }

    return schemas?.[name];
}

function watch(changed: () => void): () => void {
    return modelsStore.subscribe((next, held) => {
        if (next.schemas !== held.schemas || next.nodes !== held.nodes) {
            changed();
        }
    });
}

/** The models a schema calls, lent to the editor it is written in. */
export function modelLent(messages: Messages, words: ReferenceWords): EditorLent {
    return {
        callsOf: (text) => {
            const { listed, nodes, schemas } = modelsStore.getState();

            return listed
                ? modelReferences(text, {
                      models: modelIndex(nodes),
                      unusableIn: unusableIn(schemas),
                      words,
                  })
                : [];
        },
        labels: {
            hide: (name) => messages('closeField', { name }),
            more: (count) => messages('lentMore', { count }),
            show: (name) => messages('lentShow', { name }),
        },
        onOpen: (name, aside) => {
            openModel(name, { aside });
        },
        textOf,
        watch,
    };
}
