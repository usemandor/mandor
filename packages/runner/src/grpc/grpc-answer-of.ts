import type { CallEnd } from '@mandor/grpc';
import type { SyncResponse } from '@mandor/transport-sync';

import type { GrpcBody } from './grpc-body.js';
import { endFailureOf, type EndFailure } from './grpc-end-failure.js';
import { grpcResponseOf } from './grpc-response-of.js';
import { GrpcSendError } from './grpc-send-error.js';
import type { GrpcTranscript } from './grpc-transcript.js';

/** What of a call is known outside what the server said. */
export type CallFacts = {
    startedAt: number;
    endedAt: number;
    requestHeaders: readonly (readonly [string, string])[];
    requestBodyBytes: number;
    viaProxy: boolean;
    answerType: string;
};

function failureOf(transcript: GrpcTranscript, end: CallEnd): EndFailure | undefined {
    if (transcript.tooLarge) {
        return { code: 'request-too-large', message: 'the answer is larger than the limit' };
    }

    return endFailureOf(end, transcript.arrived);
}

/** The response of a call that ended, or its refusal with whatever had arrived by then. */
export async function grpcAnswerOf(
    transcript: GrpcTranscript,
    body: GrpcBody,
    { startedAt, endedAt, answerType, ...facts }: CallFacts,
): Promise<SyncResponse> {
    const end = await transcript.ended;

    if (transcript.broken !== undefined) {
        throw transcript.broken.error;
    }

    const bodyBytes = body.bytes;
    const response = grpcResponseOf({
        ...facts,
        end,
        metadata: transcript.metadata,
        body: await body.finish(),
        bodyBytes,
        transferredBytes: transcript.transferredBytes,
        firstByteMs: (transcript.firstByteAt ?? endedAt) - startedAt,
        totalMs: endedAt - startedAt,
    });
    const failure = failureOf(transcript, end);

    if (failure === undefined) {
        return response;
    }

    const cut = transcript.arrived ? { response, answerType } : undefined;

    throw new GrpcSendError(failure.code, failure.message, cut);
}
