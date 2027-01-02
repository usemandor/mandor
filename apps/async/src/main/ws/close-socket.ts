import { failure, wsCloseRequestSchema, type Empty, type Result } from '@mandor/ipc';
import type { OpenedSocket, ScriptEvents } from '@mandor/runner';

import type { OpeningEnd } from './opening-slot.js';
import { socketAttempt } from './socket-attempt.js';
import type { SocketManager } from './socket-manager.js';

type CloseDeps = {
    manager: Pick<SocketManager, 'close'>;
    opened: Map<string, OpenedSocket>;
    opening: Map<string, AbortController>;
    events: Pick<ScriptEvents, 'ended'>;
};

async function closeHeld(deps: CloseDeps, connectionId: string): Promise<void> {
    // The script still running before the open stops here: the socket it was for never opens. It
    // stays in the slot until it ends itself, so an open that begins meanwhile is the one that
    // replaces it, and the stopped one can tell it is no longer the latest.
    deps.opening.get(connectionId)?.abort('closed' satisfies OpeningEnd);

    deps.events.ended(connectionId);

    const closing = deps.opened.get(connectionId);

    await deps.manager.close({ connectionId });

    // An open that came while this one closed holds the slot now: only this entry leaves.
    if (deps.opened.get(connectionId) === closing) {
        deps.opened.delete(connectionId);
    }
}

export async function closeSocket(deps: CloseDeps, raw: unknown): Promise<Result<Empty>> {
    const request = wsCloseRequestSchema.safeParse(raw);

    if (!request.success) {
        return failure('bad-request', request.error.message);
    }

    // Closing has no code of its own: the contract names the two failures that can cost the
    // user a message, and a close that refused is not one of them.
    return socketAttempt('unknown', () => closeHeld(deps, request.data.connectionId));
}

/** Closes what is open and what is opening, each with the goodbye of a close somebody asked for. */
export function closeEverySocket(deps: CloseDeps): void {
    for (const connectionId of new Set([...deps.opening.keys(), ...deps.opened.keys()])) {
        // A close that refuses has nobody left to be told.
        void socketAttempt('unknown', () => closeHeld(deps, connectionId));
    }
}
