import type { ActivityRecord } from '@mandor/transport-async';

import type { FrameView } from './frame-view.js';

/** The answers that leave a subscription not standing, or unknown. */
const NOT_STANDING: ReadonlySet<string> = new Set(['refused', 'unknown']);

/** Whether a record is what a broker says of the connection or of a subscription: no message. */
export function isBrokerNote({
    broker,
    subscription,
}: Pick<ActivityRecord, 'broker' | 'subscription'>): boolean {
    return broker !== undefined || subscription !== undefined;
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

/** The publishes a broker answers for: what replies to one is its confirmation, no message. */
export function publishIds(frames: readonly FrameView[]): ReadonlySet<string> {
    return new Set(frames.flatMap((frame) => (isPublish(frame) ? (frame.id ?? []) : [])));
}

/** Whether a broker answered that it did not take something published. */
export function publishRefused(frames: readonly FrameView[]): boolean {
    return frames.some(({ refused }) => refused === true);
}
