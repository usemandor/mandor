import type { ActivityRecord } from '@mandor/transport-async';

import type { FrameView } from './frame-view.js';

/** The sends of a socket by their number, and whether one of them never left. */
export type UnsentFrames = {
    /** Keeps the frame of a send, for the line may yet say it never left. */
    follow: (record: ActivityRecord, frame: FrameView) => void;
    /** Says on the frame of a send that it never left, where that frame was kept. */
    takeBack: (record: ActivityRecord) => void;
    any: () => boolean;
};

export function newUnsentFrames(): UnsentFrames {
    const sends = new Map<number | undefined, FrameView>();
    let any = false;

    return {
        follow({ sendId }, frame) {
            if (sendId !== undefined) {
                sends.set(sendId, frame);
            }
        },
        takeBack({ sendId }) {
            const frame = sends.get(sendId);

            any = true;

            if (frame !== undefined) {
                frame.unsent = true;
            }
        },
        any: () => any,
    };
}
