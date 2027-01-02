import type { SubscriptionOutcome } from '../activity/activity-record.js';
import { SubscriptionError } from '../client/subscription-error.js';
import type { SubscriptionFailure } from '../client/subscription-failure.js';
import type { Subscribed, SubscriptionsChannel } from '../client/subscriptions-channel.js';
import { WsClientError } from '../client/ws-client-error.js';
import type { SubscribeRequest, UnsubscribeRequest } from './connection-requests.js';
import type { LiveConnection } from './live-connection.js';
import type { AskedSubscription, HeldSubscription } from './subscription-book.js';
import { noteFailure, noteGranted, noteUnsubscribed } from './subscription-notes.js';

export type Subscriber = Pick<LiveConnection, 'subscriptions'> & {
    batcher: Pick<LiveConnection['batcher'], 'record'>;
    client: Pick<LiveConnection['client'], 'state' | 'subscriptions'>;
};

/** What a failure leaves on the timeline; one refused before leaving leaves nothing. */
export const OUTCOMES: Record<SubscriptionFailure, SubscriptionOutcome | undefined> = {
    refused: 'refused',
    'connection-lost': 'unknown',
    timeout: 'unknown',
    invalid: undefined,
    unsupported: undefined,
};

/** The same for the end of a subscription. */
export const UNSUBSCRIBE_OUTCOMES: Record<SubscriptionFailure, SubscriptionOutcome | undefined> = {
    ...OUTCOMES,
    refused: 'unsubscribe-refused',
};

/** Whether the request may have reached the broker with no answer of it coming back. */
export const UNANSWERED: Record<SubscriptionFailure, boolean> = {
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
export async function answerTo<Answer>(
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
    const { held, pending, ended } = connection.subscriptions;
    const { destination } = request;
    const asked = { destination };
    const previous = held.get(destination);
    const entry = { subscription: request, confirmed: false, owed: false };

    held.set(destination, entry);
    ended.delete(destination);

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
    const { held, pending, ended } = connection.subscriptions;
    const asked = { destination };
    const entry = held.get(destination);

    held.delete(destination);
    ended.delete(destination);

    try {
        const request = channel.unsubscribe(destination);

        await answerTo(connection, asked, request, UNSUBSCRIBE_OUTCOMES);

        if (pending.has(asked)) {
            noteUnsubscribed(connection, asked);
        }
    } catch (error) {
        const { reason } = error as SubscriptionError;

        settleFailedEnd(connection.subscriptions, destination, entry, reason);

        throw error;
    } finally {
        pending.delete(asked);
    }
}

/**
 * What an end that failed leaves. Whatever was asked for after it stands. One with no answer is
 * owed to the next line; one turned down leaves the subscription held.
 */
function settleFailedEnd(
    { held, ended }: Subscriber['subscriptions'],
    destination: string,
    entry: HeldSubscription | undefined,
    reason: SubscriptionFailure,
): void {
    if (held.has(destination)) {
        return;
    }

    if (UNANSWERED[reason]) {
        ended.add(destination);

        return;
    }

    if (entry !== undefined) {
        held.set(destination, entry);
    }
}
