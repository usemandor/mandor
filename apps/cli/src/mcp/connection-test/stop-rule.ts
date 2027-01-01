import { isBrokerNote, isPublish, publishIds } from './broker-frames.js';
import type { FrameView } from './frame-view.js';
import type { WaitFor } from './test-input.js';

/** The most a test keeps: past either one it stops listening and says which. */
export const MOST_FRAMES = 100;
export const MOST_SHOWN_BYTES = 64 * 1024;

export type Full = 'max-messages' | 'max-bytes';

/** What a GraphQL operation is answered with. The greeting and the pings answer nothing. */
const ANSWERS: ReadonlySet<string> = new Set(['next', 'error']);

/** Of a gRPC call only its messages are counted: neither what opens it nor what ends it. */
const CALL_MESSAGES: ReadonlySet<string> = new Set(['message', 'unreadable']);

/** After one of these nothing more comes for a call. */
const CALL_ENDS: ReadonlySet<string> = new Set(['end', 'lost']);

/** After one of these nothing more comes for an operation. */
const ENDINGS: ReadonlySet<string> = new Set(['complete', 'error', 'lost', 'interrupted']);

export function fullOf(frames: number, bytes: number): Full | undefined {
    if (frames >= MOST_FRAMES) {
        return 'max-messages';
    }

    return bytes >= MOST_SHOWN_BYTES ? 'max-bytes' : undefined;
}

/** How the name a `waitFor` asks for is read against the one a frame carries. */
export type NameMatch = (wanted: string, named: string) => boolean;

/** Whether a frame is a message that came in: no note of a broker, no answer to a publish. */
function isArrival(frame: FrameView, published: ReadonlySet<string>): boolean {
    const { direction, timedOut, lost, replyTo } = frame;

    if (direction !== 'in' || timedOut === true || lost === true || isBrokerNote(frame)) {
        return false;
    }

    return !published.has(replyTo ?? '');
}

/** Whether an arrival is one of those `waitFor` counts. */
function counted(frame: FrameView, event: string | undefined, matches: NameMatch): boolean {
    if (frame.grpc !== undefined) {
        return CALL_MESSAGES.has(frame.grpc.frame);
    }

    // A broker may name a message unlike what was asked of it: its subscription says which.
    if (event !== undefined) {
        const named = matches(event, frame.event ?? '') || frame.subscribedTo === event;

        return frame.replyTo === undefined && named;
    }

    return frame.message === undefined || ANSWERS.has(frame.message);
}

export function conditionMet(
    frames: readonly FrameView[],
    { messages = 1, event }: WaitFor,
    matches: NameMatch,
): boolean {
    const published = publishIds(frames);
    const arrived = frames.filter((frame) => isArrival(frame, published));

    return arrived.filter((frame) => counted(frame, event, matches)).length >= messages;
}

/** Whether every call the frames speak of has ended. */
export function callsEnded(frames: readonly FrameView[]): boolean {
    const calls = frames.flatMap(({ grpc }) => (grpc === undefined ? [] : [grpc]));
    const ended = new Set(
        calls.filter(({ frame }) => CALL_ENDS.has(frame)).map(({ callId }) => callId),
    );

    return calls.every(({ callId }) => ended.has(callId));
}

/** Whether the first thing after what was sent came back, or nothing is to be waited for. */
function heardBack(frames: readonly FrameView[], from: number | null): boolean {
    // A publish nobody confirms has no answer, and a broker owes nothing else to who sent it.
    if (from === null || frames.some(isPublish)) {
        return true;
    }

    return frames.slice(from).some((frame) => frame.direction === 'in' && !isBrokerNote(frame));
}

/**
 * Whether what was sent has its answer, for a test that says no condition. An emission that asks
 * for an ack, a publish above QoS 0 and a GraphQL operation say themselves when they are done;
 * anything else is done at the first thing that comes back after it, `from` being where the first
 * one sent landed.
 */
export function answered(frames: readonly FrameView[], from: number | null): boolean {
    const out = frames.filter((frame) => frame.direction === 'out');
    const acks = out.flatMap(({ id }) => (id === undefined ? [] : [id]));
    const operations = out.filter((frame) => frame.message === 'start');

    if (acks.length + operations.length === 0) {
        return heardBack(frames, from);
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
