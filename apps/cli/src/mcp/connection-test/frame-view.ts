import type { ActivityRecord } from '@mandor/transport-async';

/** How much of one frame an agent is handed, in bytes of UTF-8. */
export const SHOWN_FRAME_BYTES = 8 * 1024;

const HIDDEN = '[redacted]';

/** One frame as the agent reads it: when it was seen, counted from the start of the test. */
export type FrameView = Omit<ActivityRecord, 'at' | 'graphql' | 'sendId'> & {
    ms: number;
    /** `data` is only its start. */
    cut?: true;
    /** What a GraphQL socket made of the frame, and the operation it belongs to. */
    message?: string | undefined;
    operationId?: string | undefined;
};

type Hide = (text: string) => string;

/** The text of a frame with every secret hidden; bytes that spell one are not handed at all. */
function hiddenData({ data, binary }: ActivityRecord, hide: Hide): string {
    if (binary !== true) {
        return hide(data);
    }

    const spelled = Buffer.from(data, 'base64').toString('utf8');

    return hide(spelled) === spelled ? hide(data) : HIDDEN;
}

/** The server writes the message of a status: it is hidden as the data of a frame is. */
function hiddenGrpc(grpc: ActivityRecord['grpc'], hide: Hide): ActivityRecord['grpc'] {
    if (grpc?.status === undefined) {
        return grpc;
    }

    return { ...grpc, status: { ...grpc.status, message: hide(grpc.status.message) } };
}

/**
 * A frame as it is answered: hidden first and cut after, so a cut never leaves the first
 * characters of a secret behind. Whole characters only, never half of one.
 */
export function frameView(record: ActivityRecord, startedAt: number, hide: Hide): FrameView {
    // The number of a send is between the line and this test: an agent reads `unsent`.
    const { at, graphql, ...rest } = { ...record, sendId: undefined };
    const hidden = hiddenData(record, hide);
    const { read } = new TextEncoder().encodeInto(hidden, new Uint8Array(SHOWN_FRAME_BYTES));

    return {
        ...rest,
        ms: Math.max(0, at - startedAt),
        data: hidden.slice(0, read),
        ...(read < hidden.length ? { cut: true } : {}),
        grpc: hiddenGrpc(record.grpc, hide),
        message: graphql?.message,
        operationId: graphql?.operationId,
    };
}
