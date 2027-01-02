import { shortNameOf } from '@mandor/grpc-editor';
import { operationIdOf, type ActivityRecord } from '@mandor/ipc';

import type { ActivityEntry } from '../activity-entry.js';
import { frameOf } from './frame-of.js';

/** An operation the timeline holds frames of: the id its frames carry and the name it was sent under. */
export type TimelineOperation = {
    /** None for an operation nobody named. */
    name: string | null;
    operationId: string;
    /** What speaks it, for its mark. */
    transport: 'graphql' | 'grpc';
};

/** The name a frame gives its operation: the item it was written in, or the method of its call. */
function namedBy(frame: ActivityRecord): string | null {
    if (frame.origin !== undefined) {
        return frame.origin;
    }

    return frame.grpc === undefined ? null : shortNameOf(frame.grpc.method, frame.grpc.method);
}

/**
 * The operations the timeline speaks of, each once, in the order its first frame arrived. The name
 * is the first one any of its frames carries: the frame that starts an operation is signed with
 * it, the ones that answer are named after it only while the window still knows it.
 */
export function operationsIn(entries: readonly ActivityEntry[]): TimelineOperation[] {
    const found = new Map<string, TimelineOperation>();

    for (const entry of entries) {
        const frame = frameOf(entry);
        const operationId = frame === undefined ? undefined : operationIdOf(frame);

        if (frame === undefined || operationId === undefined) {
            continue;
        }

        const held = found.get(operationId);
        const name = namedBy(frame);

        if (held === undefined || (held.name === null && name !== null)) {
            const transport = frame.grpc === undefined ? 'graphql' : 'grpc';

            found.set(operationId, { name, operationId, transport });
        }
    }

    return [...found.values()];
}
