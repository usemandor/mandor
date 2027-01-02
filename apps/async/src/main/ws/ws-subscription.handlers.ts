import type { HandlerIpc } from '@mandor/host';
import { CHANNELS } from '@mandor/ipc';

import { acknowledgeOverSocket } from './acknowledge-over-socket.js';
import {
    subscribeOverSocket,
    unsubscribeOverSocket,
    type SubscriptionDeps,
} from './subscription-sockets.js';
import { createTurns } from './turns.js';

/** The channels of a broker connection beyond the ones every socket has. */
export function registerWsSubscriptionHandlers(
    ipc: HandlerIpc,
    sockets: Omit<SubscriptionDeps, 'turns'>,
): () => void {
    const deps = { ...sockets, turns: createTurns() };

    ipc.handle(CHANNELS.wsSubscribe, (_event, raw) => subscribeOverSocket(deps, raw));
    ipc.handle(CHANNELS.wsUnsubscribe, (_event, raw) => unsubscribeOverSocket(deps, raw));
    ipc.handle(CHANNELS.wsAcknowledge, (_event, raw) => acknowledgeOverSocket(deps.manager, raw));

    return () => {
        ipc.removeHandler(CHANNELS.wsSubscribe);
        ipc.removeHandler(CHANNELS.wsUnsubscribe);
        ipc.removeHandler(CHANNELS.wsAcknowledge);
    };
}
