import type { ActivityRecord } from '@mandor/transport-async';

/** The frames after which a call no longer waits for a stream. */
const GOES: ReadonlySet<string> = new Set(['start', 'end', 'lost']);

/** What a test knows of the calls of a gRPC connection, told record by record. */
export type CallEndings = {
    /** Answers the id of the call this record ends, when it ends one. */
    follow: (record: ActivityRecord) => string | undefined;
    /** A call was ended by this side, or cut with no status of the server. */
    cutShort: () => boolean;
    /** The server ended a call with a status other than OK. */
    notOk: () => boolean;
    /** A call is still waiting for a free stream: it never left. */
    held: () => boolean;
};

type Grpc = NonNullable<ActivityRecord['grpc']>;

function isCut({ frame, status }: Grpc): boolean {
    return frame === 'lost' || (frame === 'end' && status?.source === 'client');
}

function isRefusal({ frame, status }: Grpc): boolean {
    return frame === 'end' && status?.source === 'server' && status.code !== 0;
}

export function newCallEndings(): CallEndings {
    const waiting = new Set<string>();
    let cut = false;
    let refused = false;

    return {
        follow({ grpc }) {
            if (grpc === undefined) {
                return undefined;
            }

            const { frame, callId } = grpc;

            if (frame === 'waiting') {
                waiting.add(callId);
            }

            if (GOES.has(frame)) {
                waiting.delete(callId);
            }

            cut ||= isCut(grpc);
            refused ||= isRefusal(grpc);

            return frame === 'end' || frame === 'lost' ? callId : undefined;
        },
        cutShort: () => cut,
        notOk: () => refused,
        held: () => waiting.size > 0,
    };
}
