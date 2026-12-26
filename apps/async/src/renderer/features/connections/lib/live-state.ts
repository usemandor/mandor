import type { WsState } from '@mandor/ipc';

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
