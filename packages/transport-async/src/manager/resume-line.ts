import type { SubscriptionError } from '../client/subscription-error.js';
import { UNANSWERED } from '../client/subscription-failure.js';
import type { Subscribed, SubscriptionsChannel } from '../client/subscriptions-channel.js';
import type { LiveConnection } from './live-connection.js';
import { resendOperations } from './operations.js';
import type { AskedSubscription, HeldSubscription } from './subscription-book.js';
import { noteFailure, noteGranted, noteUnsubscribed } from './subscription-notes.js';
import { answerTo, OUTCOMES, UNSUBSCRIBE_OUTCOMES, type Subscriber } from './subscriptions.js';

/** The request a line makes by itself, said as asked again from the second line on. */
function askedOf(destination: string, resumed: boolean): AskedSubscription {
    return resumed ? { destination, resumed } : { destination };
}

/**
 * Sends the end a kept session still waits for. It stays owed while the broker answers nothing.
 */
async function endAgain(
    connection: Subscriber,
    channel: SubscriptionsChannel,
    destination: string,
    resumed: boolean,
): Promise<void> {
    const { ended, pending } = connection.subscriptions;
    const asked = askedOf(destination, resumed);

    try {
        const request = channel.unsubscribe(destination);

        await answerTo(connection, asked, request, UNSUBSCRIBE_OUTCOMES);
        ended.delete(destination);

        if (pending.has(asked)) {
            noteUnsubscribed(connection, asked);
        }
    } catch (error) {
        if (!UNANSWERED[(error as SubscriptionError).reason]) {
            ended.delete(destination);
        }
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
    const asked = askedOf(destination, resumed);

    pending.add(asked);
    entry.owed = true;

    /** Said once: as the answer is read, or when it settles for a server that confirms nothing. */
    function take(granted: Subscribed): void {
        entry.owed = false;
        entry.confirmed = true;

        if (pending.delete(asked)) {
            noteGranted(connection, asked, granted);
        }
    }

    try {
        take(await channel.subscribe(entry.subscription, take));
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
 * What a line that opens asks for. A later one is asked again what the lost one was carrying. Of
 * subscriptions, it asks for what it owes: on the first one, what the connection opened with; on
 * a later one, what was subscribed. A broker that kept the session still has all but what an
 * earlier line asked again and never heard back about, and also what was switched off and it
 * never dropped.
 */
export function resumeLine(connection: LiveConnection, reopened: boolean): void {
    const channel = connection.client.subscriptions;

    if (reopened) {
        resendOperations(connection);
    }

    if (channel === undefined) {
        return;
    }

    const { held, ended } = connection.subscriptions;

    // A broker that kept no session has nothing left to end.
    if (!channel.sessionResumed) {
        ended.clear();
    }

    for (const destination of ended) {
        void endAgain(connection, channel, destination, reopened);
    }

    for (const entry of held.values()) {
        if (entry.owed || !channel.sessionResumed) {
            void askAgain(connection, channel, entry, reopened);
        }
    }
}
