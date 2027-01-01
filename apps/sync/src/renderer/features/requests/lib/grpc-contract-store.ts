import { failure, type ErrorCode, type GrpcContractSummary } from '@mandor/ipc';
import { fireAndForget, scopeToOrigin } from '@mandor/shell';
import { createStore } from 'zustand/vanilla';

import { syncBridge } from '../../../app/sync-bridge.js';
import { requestsStore } from '../requests-store.js';
import { sendInputOf } from './send-input.js';

/** What is known of a contract: the last one that was read, and why the last read gave none. */
export type GrpcContractFacts = {
    contract: GrpcContractSummary | null;
    detail: string;
    error: ErrorCode | null;
    loading: boolean;
    /** The count of changes to the definitions this was read at. */
    revision: number;
};

export const UNREAD_CONTRACT: GrpcContractFacts = {
    contract: null,
    detail: '',
    error: null,
    loading: false,
    revision: -1,
};

/** How many contracts no open request points at are still kept, for one that is opened again. */
const RECENT = 4;

type Facts = Readonly<Record<string, GrpcContractFacts>>;

/** The place each open request points at, by its resource. */
type Held = Readonly<Record<string, string>>;

type GrpcContractState = {
    /** Newest last. */
    facts: Facts;
    held: Held;
    /** How many times the definitions of a workspace changed since the window opened. */
    revision: number;
};

export const grpcContractStore = scopeToOrigin(
    createStore<GrpcContractState>(() => ({ facts: {}, held: {}, revision: 0 })),
);

/** Says that a definition was added, replaced, renamed or deleted: what reads one reads again. */
export function bumpGrpcDefinitions(): void {
    grpcContractStore.setState((state) => ({ revision: state.revision + 1 }));
}

/**
 * The facts worth their memory: those an open request points at, and the last few of the others.
 * A contract is megabytes for a large server, and places are without end.
 */
function worthKeeping(facts: Facts, held: Held): Facts {
    const pointed = new Set(Object.values(held));
    const others = Object.keys(facts).filter((place) => !pointed.has(place));
    const gone = new Set(others.slice(0, -RECENT));

    return Object.fromEntries(Object.entries(facts).filter(([place]) => !gone.has(place)));
}

/** Says which place a request points at: what was read for it stays while the request is open. */
export function holdGrpcContract(resource: string, place: string): void {
    grpcContractStore.setState((state) => {
        if (state.held[resource] === place) {
            return state;
        }

        const held = { ...state.held, [resource]: place };

        return { held, facts: worthKeeping(state.facts, held) };
    });
}

// A tab that closes forgets its request: what was read for it is no longer pointed at.
requestsStore.subscribe(({ requests }, before) => {
    if (requests === before.requests) {
        return;
    }

    grpcContractStore.setState((state) => {
        const open = Object.entries(state.held).filter(([resource]) => resource in requests);

        if (open.length === Object.keys(state.held).length) {
            return state;
        }

        const held = Object.fromEntries(open);

        return { held, facts: worthKeeping(state.facts, held) };
    });
});

function learn(place: string, changes: Partial<GrpcContractFacts>): void {
    grpcContractStore.setState((state) => {
        const { [place]: before = UNREAD_CONTRACT, ...others } = state.facts;
        const facts = { ...others, [place]: { ...before, ...changes } };

        return { facts: worthKeeping(facts, state.held) };
    });
}

/**
 * Reads the contract of a request, off its definition or off its server, and files it under the
 * place it was read for. A read that fails keeps the contract that was there.
 */
export function askGrpcContract(place: string, resource: string): void {
    const input = sendInputOf(resource);
    const { revision } = grpcContractStore.getState();

    if (input === null) {
        return;
    }

    holdGrpcContract(resource, place);

    const before = grpcContractStore.getState().facts[place];

    // The bar and the message of one request ask in the same commit: one question is enough.
    if (before?.loading === true && before.revision === revision) {
        return;
    }

    learn(place, { error: null, loading: true, revision });
    fireAndForget(
        syncBridge.grpc
            .contract(input)
            .catch(() => failure('unknown', 'The contract could not be asked for'))
            .then((result) => {
                // The definitions changed while it was read: a newer question is the one to answer.
                if (grpcContractStore.getState().facts[place]?.revision !== revision) {
                    return;
                }

                if (!result.ok) {
                    const { code, message } = result.error;

                    learn(place, { detail: message, error: code, loading: false });

                    return;
                }

                learn(place, { contract: result.value, detail: '', loading: false });
            }),
    );
}
