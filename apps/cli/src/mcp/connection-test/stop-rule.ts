import type { FrameView } from './frame-view.js';
import type { WaitFor } from './test-input.js';

/** The most a test keeps: past either one it stops listening and says which. */
export const MOST_FRAMES = 100;
export const MOST_SHOWN_BYTES = 64 * 1024;

export type Full = 'max-messages' | 'max-bytes';

/** What a GraphQL operation is answered with. The greeting and the pings answer nothing. */
const ANSWERS: ReadonlySet<string> = new Set(['next', 'error']);

/** After one of these nothing more comes for an operation. */
const ENDINGS: ReadonlySet<string> = new Set(['complete', 'error', 'lost', 'interrupted']);

export function fullOf(frames: number, bytes: number): Full | undefined {
    if (frames >= MOST_FRAMES) {
        return 'max-messages';
    }

    return bytes >= MOST_SHOWN_BYTES ? 'max-bytes' : undefined;
}

/** Whether a frame is one of those `waitFor` counts. */
function counted(frame: FrameView, event: string | undefined): boolean {
    if (frame.direction !== 'in' || frame.timedOut === true || frame.lost === true) {
        return false;
    }

    if (event !== undefined) {
        return frame.replyTo === undefined && frame.event === event;
    }

    return frame.message === undefined || ANSWERS.has(frame.message);
}

export function conditionMet(
    frames: readonly FrameView[],
    { messages = 1, event }: WaitFor,
): boolean {
    return frames.filter((frame) => counted(frame, event)).length >= messages;
}

/**
 * Whether what was sent has its answer, for a test that says no condition. An emission that asks
 * for an ack and a GraphQL operation say themselves when they are done; anything else is done at
 * the first thing that comes back after it, `from` being where the first one sent landed.
 */
export function answered(frames: readonly FrameView[], from: number | null): boolean {
    const out = frames.filter((frame) => frame.direction === 'out');
    const acks = out.flatMap(({ id }) => (id === undefined ? [] : [id]));
    const operations = out.filter((frame) => frame.message === 'start');

    if (acks.length + operations.length === 0) {
        return from === null || frames.slice(from).some((frame) => frame.direction === 'in');
    }

    return (
        acks.every((id) => frames.some((frame) => frame.replyTo === id && frame.lost !== true)) &&
        operations.every(({ operationId }) =>
            frames.some(
                (frame) => frame.operationId === operationId && ENDINGS.has(frame.message ?? ''),
            ),
        )
    );
}
