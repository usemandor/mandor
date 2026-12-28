import type { ModelNode } from '@mandor/schema';
import { filedActions, scopeToOrigin, type FiledActions } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

import { drawnModels } from './lib/drawn-models.js';
import {
    initialModelsSlice,
    type ModelsSlice,
    type ModelText,
    type StaleScripts,
} from './models.slice.js';

type ModelsActions = FiledActions<ModelNode> & {
    beginRead: (resource: string) => boolean;
    endRead: (resource: string) => void;
    /** Lets go of the text of a model once its last tab is gone; the next tab reads it again. */
    forgetText: (resource: string) => void;
    /** A model that took another name keeps what its tabs showed. */
    moveText: (from: string, to: string) => void;
    setText: (resource: string, text: ModelText) => void;
    /** Says the schemas of a workspace are asked for, letting go of those of another one. */
    wantSchemas: (workspaceId: string) => void;
    landSchemas: (workspaceId: string, schemas: Record<string, string>) => void;
    /** Says the schemas asked for could not be read, when none are held from before. */
    failSchemas: (workspaceId: string) => void;
    /** What was typed in one model, for whatever reads the schemas by name. */
    setSchema: (workspaceId: string, name: string, schema: string) => void;
    forgetSchemas: () => void;
    setStale: (stale: StaleScripts | null) => void;
    reset: () => void;
};

type ModelsStore = ModelsActions & ModelsSlice;
export type ModelsStoreApi = StoreApi<ModelsStore>;

function textsWithout(texts: Record<string, ModelText>, resource: string) {
    return Object.fromEntries(Object.entries(texts).filter(([each]) => each !== resource));
}

function textActions(set: ModelsStoreApi['setState'], get: () => ModelsStore) {
    return {
        beginRead: (resource: string) => {
            const state = get();

            if (state.texts[resource] !== undefined || state.reading.includes(resource)) {
                return false;
            }

            set({ reading: [...state.reading, resource] });

            return true;
        },
        endRead: (resource: string) => {
            set((state) => ({ reading: state.reading.filter((each) => each !== resource) }));
        },
        forgetText: (resource: string) => {
            set((state) => ({ texts: textsWithout(state.texts, resource) }));
        },
        moveText: (from: string, to: string) => {
            const moved = get().texts[from];

            if (moved !== undefined) {
                set((state) => ({ texts: { ...textsWithout(state.texts, from), [to]: moved } }));
            }
        },
        setText: (resource: string, text: ModelText) => {
            set((state) => ({ texts: { ...state.texts, [resource]: text } }));
        },
    };
}

function schemaActions(set: ModelsStoreApi['setState'], get: () => ModelsStore) {
    return {
        wantSchemas: (workspaceId: string) => {
            if (get().schemasOf !== workspaceId) {
                set({ schemasOf: workspaceId, schemas: null, schemasFailed: false });
            }
        },
        landSchemas: (workspaceId: string, schemas: Record<string, string>) => {
            if (get().schemasOf === workspaceId) {
                set({ schemas, schemasFailed: false });
            }
        },
        failSchemas: (workspaceId: string) => {
            const { schemas, schemasOf } = get();

            if (schemasOf === workspaceId && schemas === null) {
                set({ schemasFailed: true });
            }
        },
        setSchema: (workspaceId: string, name: string, schema: string) => {
            const { schemas, schemasOf } = get();

            if (schemasOf === workspaceId && schemas !== null) {
                set({ schemas: { ...schemas, [name]: schema } });
            }
        },
        forgetSchemas: () => {
            set({ schemasOf: null, schemas: null, schemasFailed: false });
        },
    };
}

function actionsFor(set: ModelsStoreApi['setState'], get: () => ModelsStore): ModelsActions {
    const actions: ModelsActions = {
        ...filedActions<ModelNode>(set, drawnModels),
        ...textActions(set, get),
        ...schemaActions(set, get),
        setStale: (stale) => {
            set({ stale });
        },
        reset: () => {
            set({ ...initialModelsSlice(), ...actions }, true);
        },
    };

    return actions;
}

function createModelsStore(): ModelsStoreApi {
    return createStore<ModelsStore>()((set, get) => {
        const actions = actionsFor(set, get);

        return { ...initialModelsSlice(), ...actions };
    });
}

export const modelsStore = scopeToOrigin(createModelsStore());
