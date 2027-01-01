import type { MethodKind } from '@mandor/grpc';
import type { LivePiece } from '@mandor/transport-sync';

/** One message of an answer, as the list of a stream draws it. */
export type GrpcEvent = LivePiece['events'][number];

/** How the answer of a method reads as a body. */
export type GrpcShape = {
    answerType: string;
    /** Whether its messages are listed as they arrive. */
    streams: boolean;
    /** A value as the data of one of its messages. */
    dataOf: (value: unknown) => string;
    textOf: (event: GrpcEvent) => string;
};

/** One block of `text/event-stream`: the data is a single line of JSON. */
function blockOf({ event, data }: GrpcEvent): string {
    const named = event === undefined ? '' : `event: ${event}\n`;

    return `${named}data: ${data}\n\n`;
}

const UNARY: GrpcShape = {
    answerType: 'application/json',
    streams: false,
    dataOf: (value) => JSON.stringify(value, null, 2),
    textOf: ({ data }) => data,
};

const SERVER_STREAM: GrpcShape = {
    answerType: 'text/event-stream',
    streams: true,
    dataOf: (value) => JSON.stringify(value),
    textOf: blockOf,
};

/** The methods a request sends; the ones that stream from the client stay open, and it does not. */
export const SHAPE_OF_KIND: Record<MethodKind, GrpcShape | undefined> = {
    unary: UNARY,
    server: SERVER_STREAM,
    client: undefined,
    bidi: undefined,
};
