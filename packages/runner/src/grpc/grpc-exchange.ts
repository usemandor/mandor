import { type GrpcCall, type GrpcCallOptions, startGrpcCall } from '@mandor/grpc';

import { GrpcTranscript, type TranscriptOptions } from './grpc-transcript.js';

/** One message out, and whatever the server answers with it. */
export type GrpcExchange = {
    call: Omit<GrpcCallOptions, 'onReport'>;
    /** The message as JSON text. */
    message: string;
    transcript: Omit<TranscriptOptions, 'cancel'>;
    signal: AbortSignal;
};

/** Runs the call to its end and hands back all it said. */
export async function grpcExchange({
    call,
    message,
    transcript: options,
    signal,
}: GrpcExchange): Promise<GrpcTranscript> {
    // A report can cancel the call before `startGrpcCall` has handed it back.
    const held: { call?: GrpcCall } = {};
    const cancel = (): void => {
        held.call?.cancel();
    };

    const transcript = new GrpcTranscript({ ...options, cancel });
    const running = await startGrpcCall({
        ...call,
        onReport: (report) => transcript.take(report),
    });

    held.call = running;

    signal.addEventListener('abort', cancel, { once: true });

    try {
        if (signal.aborted) {
            cancel();
        }

        if (running.writable) {
            running.send(message);
        }

        await transcript.ended;
    } finally {
        signal.removeEventListener('abort', cancel);
        running.dispose();
    }

    return transcript;
}
