import type { ErrorCode, RecordStatus, WsState } from '@mandor/ipc';
import { byName, type Connection } from '@mandor/schema';
import { scopeToOrigin } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

import type { ConnectionFault } from '../../activity/activity-entry.js';

import { initialConnectionsSlice, type ConnectionsSlice } from './connections.slice.js';
import type { DialedTarget } from './lib/dialed-target.js';

type ConnectionsActions = {
    /** Lets go of the list on screen, keeping what each connection is doing. */
    dropList: () => void;
    removeConnection: (connectionId: string) => void;
    reset: () => void;
    setActiveConnection: (connectionId: string | null) => void;
    setConnectionError: (connectionId: string, code: ErrorCode | null, message?: string) => void;
    setConnections: (connections: Connection[]) => void;
    setConnectionState: (connectionId: string, state: WsState, attempt?: number) => void;
    setDialed: (connectionId: string, target: DialedTarget | undefined) => void;
    setRecording: (connectionId: string, recording: RecordStatus) => void;
    setRenaming: (connectionId: string | null) => void;
    setRevivable: (connectionId: string, revivable: boolean) => void;
    upsertConnection: (connection: Connection) => void;
};

export type ConnectionsStore = ConnectionsActions & ConnectionsSlice;
export type ConnectionsStoreApi = StoreApi<ConnectionsStore>;

function upsert<T extends { id: string }>(list: readonly T[], entry: T): T[] {
    if (list.some((existing) => existing.id === entry.id)) {
        return list.map((existing) => (existing.id === entry.id ? entry : existing));
    }

    return [...list, entry];
}

function without<T>(entries: Record<string, T>, key: string): Record<string, T> {
    return Object.fromEntries(Object.entries(entries).filter(([each]) => each !== key));
}

/**
 * The moment each socket opened. It is stamped when the socket lands on open, kept while it stays
 * there, and forgotten as soon as it is anything else: a socket that opens again counts anew.
 */
const STATES_WITH_TARGET: ReadonlySet<WsState> = new Set([
    'open',
    'connecting',
    'reconnecting',
    'closing',
]);

/** A target belongs to a socket that is up, on its way, coming back or going down; no other. */
function updatedDialed(
    dialed: Record<string, DialedTarget>,
    connectionId: string,
    wsState: WsState,
): Record<string, DialedTarget> {
    return STATES_WITH_TARGET.has(wsState) ? dialed : without(dialed, connectionId);
}

function updatedOpenings(
    openings: Record<string, number>,
    connectionId: string,
    wsState: WsState,
): Record<string, number> {
    if (wsState !== 'open') {
        return without(openings, connectionId);
    }

    if (openings[connectionId] !== undefined) {
        return openings;
    }

    return { ...openings, [connectionId]: Date.now() };
}

function updatedFaults(
    faults: Record<string, ConnectionFault>,
    connectionId: string,
    code: ErrorCode | null,
    message: string | undefined,
): Record<string, ConnectionFault> {
    const current = faults[connectionId];

    if (code === null && current === undefined) {
        return faults;
    }

    if (code !== null && current?.code === code && current.message === message) {
        return faults;
    }

    if (code === null) {
        return Object.fromEntries(Object.entries(faults).filter(([key]) => key !== connectionId));
    }

    // The moment of the failure is stamped on arrival: it is what puts the row in the timeline.
    return { ...faults, [connectionId]: { at: Date.now(), code, message } };
}

function actionsFor(set: ConnectionsStoreApi['setState']): ConnectionsActions {
    const actions: ConnectionsActions = {
        dropList: () => {
            set({ activeConnectionId: null, connections: [], renaming: null });
        },
        /** What is gone from disk is gone from memory, live state included. */
        removeConnection: (connectionId) => {
            set((state) => ({
                activeConnectionId:
                    state.activeConnectionId === connectionId ? null : state.activeConnectionId,
                attempts: without(state.attempts, connectionId),
                connections: state.connections.filter((entry) => entry.id !== connectionId),
                dialed: without(state.dialed, connectionId),
                faults: without(state.faults, connectionId),
                openedAt: without(state.openedAt, connectionId),
                recordings: without(state.recordings, connectionId),
                renaming: state.renaming === connectionId ? null : state.renaming,
                revivable: without(state.revivable, connectionId),
                states: without(state.states, connectionId),
            }));
        },
        reset: () => {
            set({ ...initialConnectionsSlice(), ...actions }, true);
        },
        setActiveConnection: (activeConnectionId) => {
            set({ activeConnectionId });
        },
        setConnectionError: (connectionId, code, message) => {
            set((state) => ({ faults: updatedFaults(state.faults, connectionId, code, message) }));
        },
        setConnections: (connections) => {
            set({ connections: [...connections] });
        },
        setDialed: (connectionId, target) => {
            set((state) => ({
                dialed:
                    target === undefined
                        ? without(state.dialed, connectionId)
                        : { ...state.dialed, [connectionId]: target },
            }));
        },
        setRecording: (connectionId, recording) => {
            set((state) => ({
                recordings: { ...state.recordings, [connectionId]: recording },
            }));
        },
        setRenaming: (renaming) => {
            set({ renaming });
        },
        setRevivable: (connectionId, revivable) => {
            set((state) => {
                if ((state.revivable[connectionId] === true) === revivable) {
                    return state;
                }

                return {
                    revivable: revivable
                        ? { ...state.revivable, [connectionId]: true }
                        : without(state.revivable, connectionId),
                };
            });
        },
        setConnectionState: (connectionId, wsState, attempt) => {
            set((state) => ({
                states: { ...state.states, [connectionId]: wsState },
                dialed: updatedDialed(state.dialed, connectionId, wsState),
                openedAt: updatedOpenings(state.openedAt, connectionId, wsState),
                attempts:
                    attempt === undefined
                        ? state.attempts
                        : { ...state.attempts, [connectionId]: attempt },
            }));
        },
        upsertConnection: (connection) => {
            set((state) => ({
                connections: upsert(state.connections, connection).toSorted(byName),
                revivable: without(state.revivable, connection.id),
            }));
        },
    };

    return actions;
}

export function createConnectionsStore(): ConnectionsStoreApi {
    return createStore<ConnectionsStore>()((set) => {
        const actions = actionsFor(set);

        return { ...initialConnectionsSlice(), ...actions };
    });
}

export const connectionsStore = scopeToOrigin(createConnectionsStore());
