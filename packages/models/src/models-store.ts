import type { ModelNode } from '@mandor/schema';
import { filedActions, scopeToOrigin, type FiledActions } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

import { drawnModels } from './lib/drawn-models.js';
import type { ResponseAnswer } from './lib/response-answer.js';
import {
    initialModelsSlice,
    type ModelsSlice,
    type ModelText,
    type SharedNotice,
    type StaleScripts,
} from './models.slice.js';

type ModelsActions = FiledActions<ModelNode> & {
    beginRead: (resource: string) => boolean;
    endRead: (resource: string) => void;
    /** Lets go of what was read of a component once its last tab is gone. */
    forgetText: (resource: string) => void;
    /** A component that took another name keeps what its tabs showed. */
    moveText: (from: string, to: string) => void;
    setText: (resource: string, text: ModelText) => void;
    setAnswer: (resource: string, answer: ResponseAnswer) => void;
    /** Says the schemas of a workspace are asked for, letting go of those of another one. */
    wantSchemas: (workspaceId: string) => void;
    landSchemas: (workspaceId: string, schemas: Record<string, string>) => void;
    /** Says the schemas asked for could not be read, when none are held from before. */
    failSchemas: (workspaceId: string) => void;
    /** What was typed in one model, for whatever reads the schemas by name. */
    setSchema: (workspaceId: string, name: string, schema: string) => void;
    forgetSchemas: () => void;
    setStale: (stale: StaleScripts | null) => void;
    setNotice: (notice: SharedNotice | null) => void;
    reset: () => void;
};

type ModelsStore = ModelsActions & ModelsSlice;
export type ModelsStoreApi = StoreApi<ModelsStore>;

function without<Value>(held: Record<string, Value>, resource: string): Record<string, Value> {
    return Object.fromEntries(Object.entries(held).filter(([each]) => each !== resource));
}

/** The entry of one resource filed under another, when there is one. */
function refiled<Value>(
    held: Record<string, Value>,
    from: string,
    to: string,
): Record<string, Value> {
    const moved = held[from];

    return moved === undefined ? held : { ...without(held, from), [to]: moved };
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
            set((state) => ({
                texts: without(state.texts, resource),
                answers: without(state.answers, resource),
            }));
        },
        moveText: (from: string, to: string) => {
            set((state) => ({
                texts: refiled(state.texts, from, to),
                answers: refiled(state.answers, from, to),
            }));
        },
        setText: (resource: string, text: ModelText) => {
            set((state) => ({ texts: { ...state.texts, [resource]: text } }));
        },
        setAnswer: (resource: string, answer: ResponseAnswer) => {
            set((state) => ({ answers: { ...state.answers, [resource]: answer } }));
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
        setNotice: (notice) => {
            set({ notice });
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
