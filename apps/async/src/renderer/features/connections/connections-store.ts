import type { ErrorCode, RecordStatus, WsState } from '@mandor/ipc';
import { byName, type Connection } from '@mandor/schema';
import { scopeToOrigin } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

import type { ConnectionFault } from '../../activity/activity-entry.js';

import {
    initialConnectionsSlice,
    type ConnectionChange,
    type ConnectionsSlice,
} from './connections.slice.js';
import type { AskedSettings } from './lib/asked-settings.js';
import type { DialedTarget } from './lib/dialed-target.js';
import { updatedDialed, updatedOpenings, updatedReleased, without } from './lib/live-state.js';

type ConnectionsActions = {
    /** Shows the settings of a connection, or closes the ones shown. */
    askSettings: (asked: AskedSettings | undefined) => void;
    /** Lets go of the list on screen, keeping what each connection is doing. */
    dropList: () => void;
    /** Takes a connection off the list and keeps what is live of it: main has not answered. */
    hideConnection: (connectionId: string) => void;
    setPending: (next: (pending: ConnectionChange[]) => ConnectionChange[]) => void;
    releaseSocket: (connectionId: string) => void;
    removeConnection: (connectionId: string) => void;
    reset: () => void;
    setActiveConnection: (connectionId: string | null) => void;
    setConnectionError: (
        connectionId: string,
        code: ErrorCode | null,
        message?: string,
        answer?: string,
    ) => void;
    setConnections: (connections: Connection[]) => void;
    tellFailure: (connectionId: string, fault: ConnectionFault) => void;
    setConnectionState: (
        connectionId: string,
        state: WsState,
        attempt?: number,
        waitMs?: number,
    ) => void;
    setDialed: (connectionId: string, target: DialedTarget | undefined) => void;
    setHomes: (workspaceId: string, connections: readonly Connection[]) => void;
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

function sameWords(fault: ConnectionFault, said: Pick<ConnectionFault, 'answer' | 'message'>) {
    return fault.message === said.message && fault.answer === said.answer;
}

function updatedFaults(
    faults: Record<string, ConnectionFault>,
    connectionId: string,
    code: ErrorCode | null,
    said: Pick<ConnectionFault, 'answer' | 'message'>,
): Record<string, ConnectionFault> {
    const current = faults[connectionId];

    if (code === null && current === undefined) {
        return faults;
    }

    if (code !== null && current?.code === code && sameWords(current, said)) {
        return faults;
    }

    if (code === null) {
        return Object.fromEntries(Object.entries(faults).filter(([key]) => key !== connectionId));
    }

    // The moment of the failure is stamped on arrival: it is what puts the row in the timeline.
    return { ...faults, [connectionId]: { at: Date.now(), code, ...said } };
}

/** The window without anything it held of the socket under an id. */
function withoutLive(state: ConnectionsSlice, connectionId: string) {
    return {
        attempts: without(state.attempts, connectionId),
        dialed: without(state.dialed, connectionId),
        faults: without(state.faults, connectionId),
        openedAt: without(state.openedAt, connectionId),
        recordings: without(state.recordings, connectionId),
        revivable: without(state.revivable, connectionId),
        states: without(state.states, connectionId),
        waits: without(state.waits, connectionId),
    };
}

/** The list without one connection, and nothing on screen still pointing at it. */
function unlisted(state: ConnectionsSlice, connectionId: string) {
    return {
        activeConnectionId:
            state.activeConnectionId === connectionId ? null : state.activeConnectionId,
        connections: state.connections.filter((entry) => entry.id !== connectionId),
        renaming: state.renaming === connectionId ? null : state.renaming,
    };
}

function actionsFor(set: ConnectionsStoreApi['setState']): ConnectionsActions {
    const actions: ConnectionsActions = {
        askSettings: (askedSettings) => {
            set({ askedSettings });
        },
        dropList: () => {
            set({ activeConnectionId: null, connections: [], renaming: null });
        },
        /** What is gone from disk is gone from memory, live state included. */
        removeConnection: (connectionId) => {
            set((state) => ({
                ...withoutLive(state, connectionId),
                ...unlisted(state, connectionId),
            }));
        },
        hideConnection: (connectionId) => {
            set((state) => unlisted(state, connectionId));
        },
        setPending: (next) => {
            set((state) => ({ pending: next(state.pending) }));
        },
        releaseSocket: (connectionId) => {
            set((state) => ({
                ...withoutLive(state, connectionId),
                released: { ...state.released, [connectionId]: true },
            }));
        },
        reset: () => {
            set({ ...initialConnectionsSlice(), ...actions }, true);
        },
        setActiveConnection: (activeConnectionId) => {
            set({ activeConnectionId });
        },
        setConnectionError: (connectionId, code, message, answer) => {
            const said = { message, answer };

            set((state) => ({ faults: updatedFaults(state.faults, connectionId, code, said) }));
        },
        tellFailure: (connectionId, fault) => {
            set({ failure: { connectionId, fault } });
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
        setHomes: (workspaceId, connections) => {
            const homes = Object.fromEntries(connections.map(({ id }) => [id, workspaceId]));

            set((state) => ({ homes: { ...state.homes, ...homes } }));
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
        setConnectionState: (connectionId, wsState, attempt, waitMs) => {
            set((state) => ({
                waits:
                    waitMs === undefined
                        ? without(state.waits, connectionId)
                        : { ...state.waits, [connectionId]: waitMs },
                states: { ...state.states, [connectionId]: wsState },
                dialed: updatedDialed(state.dialed, connectionId, wsState),
                openedAt: updatedOpenings(state.openedAt, connectionId, wsState),
                released: updatedReleased(state.released, connectionId, wsState),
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
