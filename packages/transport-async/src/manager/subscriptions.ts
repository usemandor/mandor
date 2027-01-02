import type { SubscriptionOutcome } from '../activity/activity-record.js';
import { SubscriptionError } from '../client/subscription-error.js';
import type { SubscriptionFailure } from '../client/subscription-failure.js';
import type { Subscribed, SubscriptionsChannel } from '../client/subscriptions-channel.js';
import { WsClientError } from '../client/ws-client-error.js';
import type { SubscribeRequest, UnsubscribeRequest } from './connection-requests.js';
import type { LiveConnection } from './live-connection.js';
import type { AskedSubscription, HeldSubscription } from './subscription-book.js';
import { noteFailure, noteGranted, noteUnsubscribed } from './subscription-notes.js';

type Subscriber = Pick<LiveConnection, 'subscriptions'> & {
    batcher: Pick<LiveConnection['batcher'], 'record'>;
    client: Pick<LiveConnection['client'], 'state' | 'subscriptions'>;
};

/** What a failure leaves on the timeline; one refused before leaving leaves nothing. */
const OUTCOMES: Record<SubscriptionFailure, SubscriptionOutcome | undefined> = {
    refused: 'refused',
    'connection-lost': 'unknown',
    timeout: 'unknown',
    invalid: undefined,
    unsupported: undefined,
};

/** The same for the end of a subscription. */
const UNSUBSCRIBE_OUTCOMES: Record<SubscriptionFailure, SubscriptionOutcome | undefined> = {
    ...OUTCOMES,
    refused: 'unsubscribe-refused',
};

/** Whether the request may have reached the broker with no answer of it coming back. */
const UNANSWERED: Record<SubscriptionFailure, boolean> = {
    refused: false,
    'connection-lost': true,
    timeout: true,
    invalid: false,
    unsupported: false,
};

function channelOf({ client }: Subscriber): SubscriptionsChannel {
    if (client.subscriptions === undefined) {
        throw new SubscriptionError('unsupported', 'this connection subscribes to nothing');
    }

    if (client.state !== 'open') {
        throw new WsClientError('send', client.state);
    }

    return client.subscriptions;
}

/**
 * Waits for the broker's answer to one request. It is said only if the connection still awaits
 * it: one whose line went has already been told, and one that was closed tells nothing.
 */
async function answerTo<Answer>(
    connection: Subscriber,
    asked: AskedSubscription,
    request: Promise<Answer>,
    outcomes: typeof OUTCOMES,
): Promise<Answer> {
    const { pending } = connection.subscriptions;

    pending.add(asked);

    try {
        return await request;
    } catch (error) {
        const failure = error as SubscriptionError;
        const outcome = outcomes[failure.reason];

        if (pending.has(asked) && outcome !== undefined) {
            noteFailure(connection, asked, outcome, failure);
        }

        throw failure;
    }
}

export async function subscribe(
    connection: Subscriber,
    request: Omit<SubscribeRequest, 'connectionId'>,
): Promise<Subscribed> {
    const channel = channelOf(connection);
    const { held, pending } = connection.subscriptions;
    const { destination } = request;
    const asked = { destination };
    const previous = held.get(destination);
    const entry = { subscription: request, confirmed: false, owed: false };

    held.set(destination, entry);

    try {
        const granted = await answerTo(connection, asked, channel.subscribe(request), OUTCOMES);

        entry.confirmed = true;

        if (pending.has(asked)) {
            noteGranted(connection, asked, granted);
        }

        return granted;
    } catch (error) {
        settleFailed(held, entry, previous, (error as SubscriptionError).reason);
        throw error;
    } finally {
        pending.delete(asked);
    }
}

/**
 * What a request that failed leaves held. Whatever was asked for after it stands. One with no
 * answer is owed to the next line, as it was asked; one turned down gives way to what stood
 * before.
 */
function settleFailed(
    held: Map<string, HeldSubscription>,
    entry: HeldSubscription,
    previous: HeldSubscription | undefined,
    reason: SubscriptionFailure,
): void {
    const { destination } = entry.subscription;

    if (held.get(destination) !== entry) {
        return;
    }

    if (UNANSWERED[reason]) {
        entry.owed = true;

        return;
    }

    if (previous?.confirmed === true) {
        held.set(destination, previous);
    } else {
        held.delete(destination);
    }
}

export async function unsubscribe(
    connection: Subscriber,
    { destination }: Omit<UnsubscribeRequest, 'connectionId'>,
): Promise<void> {
    const channel = channelOf(connection);
    const { held, pending } = connection.subscriptions;
    const asked = { destination };
    const entry = held.get(destination);

    held.delete(destination);

    try {
        const request = channel.unsubscribe(destination);

        await answerTo(connection, asked, request, UNSUBSCRIBE_OUTCOMES);

        if (pending.has(asked)) {
            noteUnsubscribed(connection, asked);
        }
    } catch (error) {
        const { reason } = error as SubscriptionError;

        // The broker kept it, or never heard of the request: it stays held.
        if (!UNANSWERED[reason] && entry !== undefined && !held.has(destination)) {
            held.set(destination, entry);
        }

        throw error;
    } finally {
        pending.delete(asked);
    }
}

/**
 * Asks for one subscription a line owes, said as asked again when an earlier line had it. A
 * refusal, which the timeline tells, ends it.
 */
async function askAgain(
    connection: Subscriber,
    channel: SubscriptionsChannel,
    entry: HeldSubscription,
    resumed: boolean,
): Promise<void> {
    const { held, pending } = connection.subscriptions;
    const { destination } = entry.subscription;
    const asked: AskedSubscription = resumed ? { destination, resumed } : { destination };

    pending.add(asked);
    entry.owed = true;

    try {
        const granted = await channel.subscribe(entry.subscription);

        entry.owed = false;

        if (pending.has(asked)) {
            noteGranted(connection, asked, granted);
        }
    } catch (error) {
        const failure = error as SubscriptionError;
        // One refused before leaving, on a broker that takes less, is over like any refusal.
        const outcome = OUTCOMES[failure.reason] ?? 'refused';

        if (outcome === 'refused' && held.get(destination) === entry) {
            held.delete(destination);
        }

        if (pending.has(asked)) {
            noteFailure(connection, asked, outcome, failure);
        }
    } finally {
        pending.delete(asked);
    }
}

/**
 * A line that opens asks for what it owes: on the first one, what the connection opened with; on
 * a later one, what was subscribed. A broker that kept the session still has all but what an
 * earlier line asked again and never heard back about.
 */
export function resubscribe(connection: Subscriber, reopened: boolean): void {
    const channel = connection.client.subscriptions;

    if (channel === undefined) {
        return;
    }

    for (const entry of connection.subscriptions.held.values()) {
        if (entry.owed || !channel.sessionResumed) {
            void askAgain(connection, channel, entry, reopened);
        }
    }
}
