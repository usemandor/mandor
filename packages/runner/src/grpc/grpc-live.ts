import { LIVE_EVENT_BYTES } from '@mandor/ipc';

import type { LiveAnswer } from '../request/live-answer.js';
import { typedResponseOf } from '../request/response-of.js';
import type { GrpcEvent } from './grpc-shape.js';

/** The list of a stream as it arrives: its head once, then each message. */
export type GrpcLive = {
    open: (metadata: readonly (readonly [string, string])[]) => void;
    heard: (transferredBytes: number, event: GrpcEvent, bytes: number) => void;
};

/**
 * The status comes after the last message, so the head of a stream says none: it is drawn with
 * what arrived and nothing the server has not said.
 */
function headOf(headers: readonly (readonly [string, string])[], url: string) {
    const sizes = {
        transferredBytes: 0,
        bodyBytes: 0,
        decoded: true,
        headerBytes: 0,
        requestHeaderBytes: 0,
        requestBodyBytes: 0,
    };
    const timings = {
        dnsMs: 0,
        connectMs: 0,
        tlsMs: 0,
        firstByteMs: 0,
        totalMs: 0,
        viaProxy: false,
    };
    const head = { status: 0, statusText: '', httpVersion: '2' as const, headers, sizes, timings };
    const body = { kind: 'inline' as const, bytes: new Uint8Array() };

    return typedResponseOf({ ...head, body, redirects: [] }, url, 'text/event-stream');
}

/** Tells whoever listens of a stream; nobody listening, nothing is told. */
export function grpcLiveOf(live: LiveAnswer | undefined, url: string): GrpcLive {
    let opened = false;

    return {
        open: (metadata) => {
            if (!opened) {
                opened = true;
                live?.head(headOf(metadata, url));
            }
        },
        heard: (transferredBytes, event, bytes) => {
            if (bytes > LIVE_EVENT_BYTES) {
                live?.oversized();

                return;
            }

            live?.events({ transferredBytes, events: [event] });
        },
    };
}
