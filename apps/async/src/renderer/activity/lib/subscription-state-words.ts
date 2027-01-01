import type { useMessages } from '@mandor/i18n';
import type { WsState, WsSubscriptionOutcome, WsSubscriptionState } from '@mandor/ipc';
import type { SubscriptionEntry } from '@mandor/schema';

type Labels = ReturnType<typeof useMessages<'connections'>>;

/** The states of a socket in which what it was asked for is still to be answered. */
const ASKING: ReadonlySet<WsState> = new Set<WsState>(['connecting', 'open', 'reconnecting']);

const SAID: Record<WsSubscriptionOutcome, (state: WsSubscriptionState, labels: Labels) => string> =
    {
        refused: ({ reason }, labels) =>
            reason === undefined
                ? labels('subscriptionRefused')
                : `${labels('subscriptionRefused')}: ${reason}`,
        subscribed: ({ qos }) => `QoS ${String(qos ?? 0)}`,
        unconfirmed: (_state, labels) => labels('subscriptionUnconfirmed'),
        unknown: (_state, labels) => labels('subscriptionUnknown'),
        unsubscribed: () => '',
        'unsubscribe-refused': (_state, labels) => labels('subscriptionEndRefused'),
    };

/**
 * What one subscription of an open connection stands at: asked, granted with its QoS or refused
 * with the broker's reason. Nothing for one switched off or for a connection that is closed.
 */
export function subscriptionStateWords(
    entry: SubscriptionEntry,
    state: WsSubscriptionState | undefined,
    socket: WsState,
    labels: Labels,
): string {
    if (state !== undefined) {
        return SAID[state.outcome](state, labels);
    }

    return entry.enabled && ASKING.has(socket) ? labels('subscriptionAsked') : '';
}
