import type { RequestBody, SendableItem, TextMemory } from '@mandor/schema';
import { scopeToOrigin } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

import { initialExamplesSlice, type ExampleDraft, type ExamplesSlice } from './examples.slice.js';
import {
    initialRequestsSlice,
    type BodyFamily,
    type PendingRequest,
    type RequestsSlice,
} from './requests.slice.js';
import { initialResponsesSlice, type ResponsesSlice, type SendOutcome } from './responses.slice.js';

type RequestsActions = {
    beginRead: (resource: string) => void;
    beginSend: (resource: string, sendId: string) => void;
    clearExampleDraft: (resource: string) => void;
    clearPending: (resource: string) => void;
    /** Lets go of the answer of the last send: the resource reads as never sent. */
    clearSend: (resource: string) => void;
    finishRead: (resource: string, request: SendableItem | null) => void;
    finishSend: (resource: string, sendId: string, outcome: SendOutcome) => void;
    /** Lets go of a request once its last view is gone; a read or a send still in flight finds nothing to fill. */
    forget: (resource: string) => void;
    /**
     * What is filed under a request, or under anything hanging from it, goes with it when its
     * resource changes: the answer on screen and what is typed are still of the same thing.
     */
    followMove: (from: string, to: string) => void;
    /** The draft and the send of an example go with it when its name, and so its resource, changes. */
    moveExample: (from: string, to: string) => void;
    reset: () => void;
    setExampleDraft: (resource: string, draft: ExampleDraft) => void;
    setPending: (resource: string, pending: PendingRequest) => void;
    /** Keeps what the url bar remembers of a request; one with nothing in it leaves nothing kept. */
    setBarMemory: (resource: string, memory: TextMemory) => void;
    /** Keeps what a request held in the kind it leaves, for when it comes back. */
    setAside: (resource: string, request: SendableItem) => void;
    /** Keeps what was written in a family of body the request leaves. */
    setBodyAside: (resource: string, family: BodyFamily, body: RequestBody) => void;
    setRequest: (resource: string, request: SendableItem) => void;
};

type RequestsStore = RequestsActions & RequestsSlice & ResponsesSlice & ExamplesSlice;
export type RequestsStoreApi = StoreApi<RequestsStore>;

function without<Value>(entries: Record<string, Value>, key: string): Record<string, Value> {
    return Object.fromEntries(Object.entries(entries).filter(([each]) => each !== key));
}

function moved<Value>(
    entries: Record<string, Value>,
    from: string,
    to: string,
): Record<string, Value> {
    const entry = entries[from];

    return entry === undefined ? entries : { ...without(entries, from), [to]: entry };
}

/** The entries with what is filed at a resource, or under it, taken to where that went. */
function followed<Value>(
    entries: Record<string, Value>,
    from: string,
    to: string,
): Record<string, Value> {
    const isCarried = (resource: string): boolean =>
        resource === from || resource.startsWith(`${from}/`);

    if (!Object.keys(entries).some(isCarried)) {
        return entries;
    }

    return Object.fromEntries(
        Object.entries(entries).map(([resource, entry]) => [
            isCarried(resource) ? `${to}${resource.slice(from.length)}` : resource,
            entry,
        ]),
    );
}

function actionsFor(set: RequestsStoreApi['setState']): RequestsActions {
    const actions: RequestsActions = {
        beginRead: (resource) => {
            set((state) => ({ reading: [...state.reading, resource] }));
        },
        /** A new send leaves nothing of the last one: its answer is not the answer to this. */
        beginSend: (resource, sendId) => {
            set((state) => ({
                sends: { ...state.sends, [resource]: { sendId, state: 'sending' } },
            }));
        },
        clearExampleDraft: (resource) => {
            set((state) => ({ exampleDrafts: without(state.exampleDrafts, resource) }));
        },
        clearPending: (resource) => {
            set((state) => ({ pendings: without(state.pendings, resource) }));
        },
        clearSend: (resource) => {
            set((state) => ({ sends: without(state.sends, resource) }));
        },
        /**
         * A read that brought nothing leaves the resource without an entry. The tab stays empty
         * and says so; what went wrong was already told as a toast by whoever asked.
         */
        finishRead: (resource, request) => {
            set((state) => ({
                reading: state.reading.filter((each) => each !== resource),
                requests:
                    request === null || !state.reading.includes(resource)
                        ? state.requests
                        : { ...state.requests, [resource]: request },
            }));
        },
        forget: (resource) => {
            set((state) => ({
                asides: without(state.asides, resource),
                barMemories: without(state.barMemories, resource),
                bodyAsides: without(state.bodyAsides, resource),
                exampleDrafts: without(state.exampleDrafts, resource),
                pendings: without(state.pendings, resource),
                reading: state.reading.filter((each) => each !== resource),
                requests: without(state.requests, resource),
                sends: without(state.sends, resource),
            }));
        },
        /**
         * Only the send still in flight is answered: a late one finds its place taken. The answer
         * keeps the id of its send, which is what the output of its scripts is filed under.
         */
        finishSend: (resource, sendId, outcome) => {
            set((state) => {
                const entry = state.sends[resource];

                if (entry?.state !== 'sending' || entry.sendId !== sendId) {
                    return state;
                }

                return { sends: { ...state.sends, [resource]: { ...outcome, sendId } } };
            });
        },
        /** A read its tab already asked for at the new place would write over what was typed. */
        followMove: (from, to) => {
            set((state) => ({
                asides: followed(state.asides, from, to),
                barMemories: followed(state.barMemories, from, to),
                bodyAsides: followed(state.bodyAsides, from, to),
                exampleDrafts: followed(state.exampleDrafts, from, to),
                pendings: followed(state.pendings, from, to),
                reading:
                    state.requests[from] === undefined
                        ? state.reading
                        : state.reading.filter((each) => each !== to),
                requests: followed(state.requests, from, to),
                sends: followed(state.sends, from, to),
            }));
        },
        moveExample: (from, to) => {
            set((state) => ({
                bodyAsides: moved(state.bodyAsides, from, to),
                exampleDrafts: moved(state.exampleDrafts, from, to),
                sends: moved(state.sends, from, to),
            }));
        },
        reset: () => {
            set(
                {
                    ...initialRequestsSlice(),
                    ...initialResponsesSlice(),
                    ...initialExamplesSlice(),
                    ...actions,
                },
                true,
            );
        },
        setAside: (resource, request) => {
            set((state) => ({
                asides: {
                    ...state.asides,
                    [resource]: { ...state.asides[resource], [request.kind]: request },
                },
            }));
        },
        setBodyAside: (resource, family, body) => {
            set((state) => ({
                bodyAsides: {
                    ...state.bodyAsides,
                    [resource]: { ...state.bodyAsides[resource], [family]: body },
                },
            }));
        },
        /** What the panel edited, in front of the write: two views of the item agree at once. */
        setRequest: (resource, request) => {
            set((state) => ({ requests: { ...state.requests, [resource]: request } }));
        },
        /** What was typed into an example: it waits for Ctrl+S, apart from its request's draft. */
        setExampleDraft: (resource, draft) => {
            set((state) => ({ exampleDrafts: { ...state.exampleDrafts, [resource]: draft } }));
        },
        setBarMemory: (resource, memory) => {
            const isEmpty = memory.gone.length === 0 && memory.typing === undefined;

            set((state) => ({
                barMemories: isEmpty
                    ? without(state.barMemories, resource)
                    : { ...state.barMemories, [resource]: memory },
            }));
        },
        setPending: (resource, pending) => {
            set((state) => ({ pendings: { ...state.pendings, [resource]: pending } }));
        },
    };

    return actions;
}

export function createRequestsStore(): RequestsStoreApi {
    return createStore<RequestsStore>()((set) => {
        const actions = actionsFor(set);

        return {
            ...initialRequestsSlice(),
            ...initialResponsesSlice(),
            ...initialExamplesSlice(),
            ...actions,
        };
    });
}

export const requestsStore = scopeToOrigin(createRequestsStore());
