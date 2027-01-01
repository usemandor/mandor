import { failure, type ErrorCode, type GrpcContractSummary, type Result } from '@mandor/ipc';
import { fireAndForget, scopeToOrigin } from '@mandor/shell';
import { createStore } from 'zustand/vanilla';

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

/** How a contract is read: each app asks with what it dials. */
export type GrpcContractRead = () => Promise<Result<GrpcContractSummary>>;

/** How many contracts no open tab points at are still kept, for one that is opened again. */
const RECENT = 4;

type Facts = Readonly<Record<string, GrpcContractFacts>>;

/** The place each holder points at: a request by its tab, a connection by its id. */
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
 * The facts worth their memory: those something open points at, and the last few of the others.
 * A contract is megabytes for a large server, and places are without end.
 */
function worthKeeping(facts: Facts, held: Held): Facts {
    const pointed = new Set(Object.values(held));
    const others = Object.keys(facts).filter((place) => !pointed.has(place));
    const gone = new Set(others.slice(0, -RECENT));

    return Object.fromEntries(Object.entries(facts).filter(([place]) => !gone.has(place)));
}

/** Says which place a holder points at: what was read for it stays while it is open. */
export function holdGrpcContract(holder: string, place: string): void {
    grpcContractStore.setState((state) => {
        if (state.held[holder] === place) {
            return state;
        }

        const held = { ...state.held, [holder]: place };

        return { held, facts: worthKeeping(state.facts, held) };
    });
}

/** Forgets the holders that closed: what was read for them is no longer pointed at. */
export function releaseGrpcContracts(isOpen: (holder: string) => boolean): void {
    grpcContractStore.setState((state) => {
        const open = Object.entries(state.held).filter(([holder]) => isOpen(holder));

        if (open.length === Object.keys(state.held).length) {
            return state;
        }

        const held = Object.fromEntries(open);

        return { held, facts: worthKeeping(state.facts, held) };
    });
}

function learn(place: string, changes: Partial<GrpcContractFacts>): void {
    grpcContractStore.setState((state) => {
        const { [place]: before = UNREAD_CONTRACT, ...others } = state.facts;
        const facts = { ...others, [place]: { ...before, ...changes } };

        return { facts: worthKeeping(facts, state.held) };
    });
}

/**
 * Reads a contract, off its definition or off its server, and files it under the place it was read
 * for. A read that fails keeps the contract that was there.
 */
export function askGrpcContract(place: string, holder: string, read: GrpcContractRead): void {
    const { revision } = grpcContractStore.getState();

    holdGrpcContract(holder, place);

    const before = grpcContractStore.getState().facts[place];

    // The bar and the message of one tab ask in the same commit: one question is enough.
    if (before?.loading === true && before.revision === revision) {
        return;
    }

    learn(place, { error: null, loading: true, revision });
    fireAndForget(
        read()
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
