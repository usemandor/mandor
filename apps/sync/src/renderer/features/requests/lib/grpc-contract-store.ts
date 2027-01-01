import { failure, type ErrorCode, type GrpcContractSummary } from '@mandor/ipc';
import { fireAndForget, scopeToOrigin } from '@mandor/shell';
import { createStore } from 'zustand/vanilla';

import { syncBridge } from '../../../app/sync-bridge.js';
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

type GrpcContractState = {
    facts: Readonly<Record<string, GrpcContractFacts>>;
    /** How many times the definitions of a workspace changed since the window opened. */
    revision: number;
};

export const grpcContractStore = scopeToOrigin(
    createStore<GrpcContractState>(() => ({ facts: {}, revision: 0 })),
);

/** Says that a definition was added, replaced, renamed or deleted: what reads one reads again. */
export function bumpGrpcDefinitions(): void {
    grpcContractStore.setState((state) => ({ revision: state.revision + 1 }));
}

function learn(place: string, changes: Partial<GrpcContractFacts>): void {
    grpcContractStore.setState((state) => ({
        facts: {
            ...state.facts,
            [place]: { ...(state.facts[place] ?? UNREAD_CONTRACT), ...changes },
        },
    }));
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
                if (!result.ok) {
                    const { code, message } = result.error;

                    learn(place, { detail: message, error: code, loading: false });

                    return;
                }

                learn(place, { contract: result.value, detail: '', loading: false });
            }),
    );
}
