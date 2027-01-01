import type { WsActivityPush, WsSubscriptionState } from '@mandor/ipc';

import type { LiveBroker } from '../live-broker-store.js';

const NOTHING: LiveBroker = { subscriptions: {} };

/** The client id the last connection of the batch was given, if the batch tells one. */
function clientIdOf({ records }: WsActivityPush): string | undefined {
    const told = records.flatMap((record) => record.broker ?? []);

    return told.findLast((broker) => broker.kind === 'connected')?.clientId;
}

/** What is known of a broker after one more batch; the same value when the batch says nothing. */
export function heardOf(
    held: LiveBroker | undefined,
    push: WsActivityPush,
): LiveBroker | undefined {
    const clientId = clientIdOf(push);
    const states = push.subscriptions ?? [];

    if (clientId === undefined && states.length === 0) {
        return held;
    }

    const filters = states.map((state): [string, string] => [state.destination, state.filter]);

    return {
        clientId: clientId ?? held?.clientId,
        filters: { ...held?.filters, ...Object.fromEntries(filters) },
        subscriptions: states.reduce(withState, (held ?? NOTHING).subscriptions),
    };
}

/** One answer over the ones held: an unsubscribed filter is no longer one of them. */
function withState(
    held: LiveBroker['subscriptions'],
    state: WsSubscriptionState,
): LiveBroker['subscriptions'] {
    const next = new Map(Object.entries(held)).set(state.destination, state);

    if (state.outcome === 'unsubscribed') {
        next.delete(state.destination);
    }

    return Object.fromEntries(next);
}
