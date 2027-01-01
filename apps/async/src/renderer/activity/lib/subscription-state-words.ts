import type { useMessages } from '@mandor/i18n';
import type { WsState, WsSubscriptionOutcome, WsSubscriptionState } from '@mandor/ipc';
import type { ConnectionTransport, SubscriptionEntry } from '@mandor/schema';

type Labels = ReturnType<typeof useMessages<'connections'>>;

/** The states of a socket in which what it was asked for is still to be answered. */
const ASKING: ReadonlySet<WsState> = new Set<WsState>(['connecting', 'open', 'reconnecting']);

/** One subscription as the window holds it: how its line asks and what its socket stands at. */
export type AskedLine = {
    entry: SubscriptionEntry;
    socket: WsState;
    state: WsSubscriptionState | undefined;
    transport: ConnectionTransport;
};

/** What a broker granted, in the terms of each: a QoS, or how STOMP takes the answers. */
const GRANTED: Readonly<Partial<Record<ConnectionTransport, (line: AskedLine) => string>>> = {
    stomp: ({ entry }) => entry.stomp?.ack ?? 'auto',
};

function grantedQos({ state }: AskedLine): string {
    return `QoS ${String(state?.qos ?? 0)}`;
}

type Said = (line: AskedLine, labels: Labels) => string;

const SAID: Record<WsSubscriptionOutcome, Said> = {
    refused: ({ state }, labels) =>
        [labels('subscriptionRefused'), state?.reason].filter(Boolean).join(': '),
    subscribed: (line) => (GRANTED[line.transport] ?? grantedQos)(line),
    unconfirmed: (_line, labels) => labels('subscriptionUnconfirmed'),
    unknown: (_line, labels) => labels('subscriptionUnknown'),
    unsubscribed: () => '',
    'unsubscribe-refused': (_line, labels) => labels('subscriptionEndRefused'),
};

/**
 * What one subscription of an open connection stands at: asked, granted as its broker says it or
 * refused with the reason. Nothing for one switched off or for a connection that is closed.
 */
export function subscriptionStateWords(line: AskedLine, labels: Labels): string {
    const { entry, socket, state } = line;

    if (state !== undefined) {
        return SAID[state.outcome](line, labels);
    }

    return entry.enabled && ASKING.has(socket) ? labels('subscriptionAsked') : '';
}
