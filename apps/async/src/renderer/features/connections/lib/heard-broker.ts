import type { WsActivityPush, WsSubscriptionState } from '@mandor/ipc';

/** What a broker has said of one connection while it was open. */
export type LiveBroker = {
    /** The client id of the last connection: the one written, or the one the broker gave. */
    clientId?: string | undefined;
    /** What became of each subscription, by the filter as the connection writes it. */
    subscriptions: Readonly<Record<string, WsSubscriptionState>>;
    /**
     * Each filter as it was resolved, by how it is written. Kept once the socket is gone: what
     * arrived through one is still on the timeline.
     */
    filters?: Readonly<Record<string, string>> | undefined;
};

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
