import type { ActivityRecord } from '@mandor/ipc';

/** What was left undone: a message of a call that ended first, or what the drop cut. */
export function cutShortWordOf({
    grpc,
    unsent,
}: ActivityRecord): 'notSentCall' | 'notSentCut' | 'replyLost' {
    if (unsent !== true) {
        return 'replyLost';
    }

    return grpc === undefined ? 'notSentCut' : 'notSentCall';
}
