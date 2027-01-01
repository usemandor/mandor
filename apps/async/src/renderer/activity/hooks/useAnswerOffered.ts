import type { WsSubscriptionOutcome, WsSubscriptionState } from '@mandor/ipc';
import { useStore } from 'zustand';

import { connectionsStore } from '../../features/connections/connections-store.js';
import { liveBrokerStore } from '../../features/connections/live-broker-store.js';
import { selectConnectionStateFor } from '../../features/connections/selectors.js';

/** The outcomes of a subscription that still stands at the broker, as far as anyone knows. */
const STANDS: Readonly<Partial<Record<WsSubscriptionOutcome, true>>> = {
    subscribed: true,
    unconfirmed: true,
};

/** A message that named no subscription hangs on the line alone. */
function stillStands(
    held: Readonly<Record<string, WsSubscriptionState>> | undefined,
    subscription: number | undefined,
): boolean {
    if (subscription === undefined) {
        return true;
    }

    return Object.values(held ?? {}).some(
        ({ id, outcome }) => id === subscription && STANDS[outcome] === true,
    );
}

/**
 * Whether the broker still takes an answer for a message: the connection is open and the
 * subscription that brought it stands. A line that reconnects has forgotten the message.
 */
export function useAnswerOffered(connectionId: string, subscription: number | undefined): boolean {
    const socket = useStore(connectionsStore, selectConnectionStateFor(connectionId));
    const stands = useStore(liveBrokerStore, (kept) =>
        stillStands(kept.byConnection[connectionId]?.subscriptions, subscription),
    );

    return socket === 'open' && stands;
}
