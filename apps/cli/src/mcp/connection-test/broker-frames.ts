import type { ActivityRecord } from '@mandor/transport-async';

import type { FrameView } from './frame-view.js';

/** The answers that leave a subscription not standing, or unknown. */
const NOT_STANDING: ReadonlySet<string> = new Set(['refused', 'unknown']);

type BrokerWords = Pick<ActivityRecord, 'broker' | 'refused' | 'replyTo' | 'subscription'>;

/** Whether a broker turned something down without saying what: the ERROR of STOMP. */
function isBrokerError({ refused, replyTo }: BrokerWords): boolean {
    return refused === true && replyTo === undefined;
}

/** Whether a record is what a broker says of the connection or of a subscription: no message. */
export function isBrokerNote(record: BrokerWords): boolean {
    return (
        record.broker !== undefined || record.subscription !== undefined || isBrokerError(record)
    );
}

/** Whether each of the filters asked for has had its answer, whatever it was. */
export function subscriptionsAnswered(frames: readonly FrameView[], asked: number): boolean {
    const answered = new Set(
        frames.flatMap(({ subscription, event }) => (subscription === undefined ? [] : [event])),
    );

    return answered.size >= asked;
}

export function subscriptionsStand(frames: readonly FrameView[], asked: number): boolean {
    const refused = frames.some(({ subscription }) => NOT_STANDING.has(subscription ?? ''));

    return !refused && subscriptionsAnswered(frames, asked);
}

/** Whether a frame left for a broker: with a delivery grade, or with headers beside it. */
export function isPublish({ direction, qos, properties }: FrameView): boolean {
    return direction === 'out' && (qos !== undefined || properties !== undefined);
}

/** Whether something left that nobody will answer for: a publish with no confirmation asked. */
export function unconfirmed(frames: readonly FrameView[]): boolean {
    return frames.some((frame) => isPublish(frame) && frame.id === undefined);
}

/** The publishes a broker answers for: what replies to one is its confirmation, no message. */
export function publishIds(frames: readonly FrameView[]): ReadonlySet<string> {
    return new Set(frames.flatMap((frame) => (isPublish(frame) ? (frame.id ?? []) : [])));
}

/** Whether a broker answered that it did not take something published. */
export function publishRefused(frames: readonly FrameView[]): boolean {
    return frames.some(({ refused }) => refused === true);
}
