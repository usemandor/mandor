import type { WsClientState } from '../client/ws-client-state.js';
import type { StompFrame } from './stomp-frame.js';

type Reaction = (frame: StompFrame) => void;

type Handlers = Record<'greeted' | 'refused' | 'answered' | 'arrived', Reaction>;

export type StompReactions = Partial<Record<WsClientState, Partial<Record<string, Reaction>>>>;

/**
 * What a frame nobody waits for says, by the state it arrives in: before the greeting, that no
 * broker is there, as a CONNECT echoed back does. Past the goodbye it is only late.
 */
export const UNAWAITED_FRAME: Partial<Record<WsClientState, 'foreign' | 'protocol'>> = {
    connecting: 'foreign',
    open: 'protocol',
};

/** What each frame of the server does, by the state it arrives in. */
export function reactionsOf({ greeted, refused, answered, arrived }: Handlers): StompReactions {
    const open = { ERROR: refused, RECEIPT: answered, MESSAGE: arrived };

    return {
        connecting: { CONNECTED: greeted, ERROR: refused },
        open,
        // A server may answer the goodbye itself with an ERROR, and what it delivered before
        // taking the goodbye did arrive.
        closing: open,
    };
}
