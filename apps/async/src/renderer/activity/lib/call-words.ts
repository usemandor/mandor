import type { useMessages } from '@mandor/i18n';
import type { ActivityRecord, WsGrpcFrame, WsGrpcFrameKind } from '@mandor/ipc';

type Labels = ReturnType<typeof useMessages<'connections'>>;

/** The frames of a call that carry a message; every other one is said by the app. */
const MESSAGES: ReadonlySet<WsGrpcFrameKind> = new Set(['message', 'unreadable']);

const TITLE_OF_FRAME = {
    end: 'callEnded',
    'half-close': 'callSendingEnded',
    lost: 'callLost',
    message: 'directionIn',
    metadata: 'callMetadata',
    start: 'callStarted',
    unreadable: 'directionIn',
    waiting: 'callWaiting',
} as const satisfies Record<WsGrpcFrameKind, string>;

const WORD_OF_SOURCE = {
    client: 'callEndedByClient',
    server: 'callEndedByServer',
} as const;

/** The frames whose status some side set; a lost call was ended by neither. */
const NAMES_ITS_SIDE: ReadonlySet<WsGrpcFrameKind> = new Set(['end']);

/** The status of a call that nobody cancelled and that the server did not answer well. */
const OK = 0;
const CANCELLED = 1;

export type CallNote = ActivityRecord & { grpc: WsGrpcFrame };

/** Whether a frame is what the app says of a call, not a message of it. */
export function isCallNote(record: ActivityRecord): record is CallNote {
    const { grpc, unsent } = record;

    return grpc !== undefined && unsent !== true && !MESSAGES.has(grpc.frame);
}

/** A call that ended badly: lost, or with a status other than OK that this side did not ask for. */
export function isCallFailed({ frame, status }: WsGrpcFrame): boolean {
    if (frame === 'lost') {
        return true;
    }

    const cancelled = status?.source === 'client' && status.code === CANCELLED;

    return status !== undefined && status.code !== OK && !cancelled;
}

/**
 * What the end of a call brought: its status with what was said of it, and who set it. Of a call
 * that was lost nobody set it, so no side is named.
 */
function statusFacts({ frame, status }: WsGrpcFrame, labels: Labels) {
    if (status === undefined) {
        return { outcome: [], who: [] };
    }

    const code = `${status.name} (${String(status.code)})`;
    const said = status.message === '' ? [] : [status.message];
    const who = NAMES_ITS_SIDE.has(frame) ? [labels(WORD_OF_SOURCE[status.source])] : [];

    return { outcome: [code, ...said], who };
}

/** The title of what the app says of a call, how it ended and who ended it. */
export function callNoteWords(grpc: WsGrpcFrame, labels: Labels) {
    return { ...statusFacts(grpc, labels), title: labels(TITLE_OF_FRAME[grpc.frame]) };
}

/** What a message of a call adds of itself: that it could not be read, and why. */
export function callFrameFacts({ grpc, reason }: ActivityRecord, labels: Labels): string[] {
    if (grpc?.frame !== 'unreadable') {
        return [];
    }

    return reason === undefined ? [labels('callUnreadable')] : [labels('callUnreadable'), reason];
}
