import type { ErrorCode, WsState } from '@mandor/ipc';

import type { ConnectionFault } from '../../../activity/activity-entry.js';

import type { DialedTarget } from './dialed-target.js';

/** Whether what is sent through the connection goes: its socket is up, or on its way up. */
export function carriesSends(state: WsState): boolean {
    return state === 'open' || state === 'connecting';
}

/**
 * Whether closing the connection means something: the socket is up, on its way, or waiting for
 * its next attempt. The last two are the ones a person cancels, so they count the way an open
 * socket does.
 */
export function isLive(state: WsState): boolean {
    return carriesSends(state) || state === 'reconnecting';
}

/** The entries without the one of this key. */
export function without<T>(entries: Record<string, T>, key: string): Record<string, T> {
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
export function updatedDialed(
    dialed: Record<string, DialedTarget>,
    connectionId: string,
    wsState: WsState,
): Record<string, DialedTarget> {
    return STATES_WITH_TARGET.has(wsState) ? dialed : without(dialed, connectionId);
}

export function updatedOpenings(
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

/** A socket that starts connecting is a new one: the mark of the one let go leaves with it. */
export function updatedReleased(
    released: Record<string, true>,
    connectionId: string,
    wsState: WsState,
): Record<string, true> {
    if (wsState !== 'connecting') {
        return released;
    }

    return without(released, connectionId);
}

function sameWords(fault: ConnectionFault, said: Pick<ConnectionFault, 'answer' | 'message'>) {
    return fault.message === said.message && fault.answer === said.answer;
}

/** The faults of the window with the one of this connection said, changed or cleared. */
export function updatedFaults(
    faults: Record<string, ConnectionFault>,
    connectionId: string,
    code: ErrorCode | null,
    said: Pick<ConnectionFault, 'answer' | 'message' | 'transport'>,
): Record<string, ConnectionFault> {
    const current = faults[connectionId];

    if (code === null && current === undefined) {
        return faults;
    }

    if (code !== null && current?.code === code && sameWords(current, said)) {
        return faults;
    }

    if (code === null) {
        return without(faults, connectionId);
    }

    // The moment of the failure is stamped on arrival: it is what puts the row in the timeline.
    return { ...faults, [connectionId]: { at: Date.now(), code, ...said } };
}
