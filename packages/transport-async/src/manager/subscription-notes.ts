import { recordOf, type ActivityRecord } from '../activity/activity-record.js';
import type { SubscriptionError } from '../client/subscription-error.js';
import { UNANSWERED } from '../client/subscription-failure.js';
import type { Subscribed } from '../client/subscriptions-channel.js';
import type { LiveConnection } from './live-connection.js';
import type { AskedSubscription } from './subscription-book.js';

type Timeline = { batcher: Pick<LiveConnection['batcher'], 'record'> };

type Said = Pick<
    ActivityRecord,
    'subscription' | 'subscriptionId' | 'qos' | 'reason' | 'reasonCode'
>;

/** One entry of the timeline about a subscription; one asked again by itself says so. */
function note(connection: Timeline, { destination, resumed }: AskedSubscription, said: Said): void {
    connection.batcher.record({
        ...recordOf('in', '', undefined, destination),
        ...said,
        ...(resumed === true ? { resumed } : {}),
    });
}

export function noteGranted(
    connection: Timeline,
    asked: AskedSubscription,
    { mqtt, stomp, unconfirmed }: Subscribed,
): void {
    note(connection, asked, {
        subscription: unconfirmed === true ? 'unconfirmed' : 'subscribed',
        ...(mqtt === undefined ? {} : { qos: mqtt.qos }),
        ...(stomp === undefined ? {} : { subscriptionId: stomp.id }),
    });
}

export function noteUnsubscribed(connection: Timeline, asked: AskedSubscription): void {
    note(connection, asked, { subscription: 'unsubscribed' });
}

/**
 * What the broker answered, or that nobody knows what it did. A wait
 * that ran out adds no words: the outcome already says it.
 */
export function noteFailure(
    connection: Timeline,
    asked: AskedSubscription,
    subscription: ActivityRecord['subscription'],
    { message, code, reason }: Pick<SubscriptionError, 'message' | 'code' | 'reason'>,
): void {
    note(connection, asked, {
        subscription,
        ...(UNANSWERED[reason] ? {} : { reason: message }),
        ...(code === undefined ? {} : { reasonCode: code }),
    });
}

/**
 * The line went with requests unanswered: each is said at once, as nobody knows of it, with the
 * last words of the server. They may speak of another request, so they refuse none.
 */
export function loseSubscriptions(
    connection: Timeline & Pick<LiveConnection, 'subscriptions'>,
    said?: string,
): void {
    const { pending } = connection.subscriptions;

    for (const asked of pending) {
        note(connection, asked, {
            subscription: 'unknown',
            ...(said === undefined || said === '' ? {} : { reason: said }),
        });
    }

    pending.clear();
}
