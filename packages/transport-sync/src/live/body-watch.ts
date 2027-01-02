import { EventStreamParser, type StreamEvent } from '@mandor/event-stream';

import type { LiveHead, LivePort } from './live-port.js';

/** Handed each decoded piece of a body that is kept, and the wire bytes received so far. */
export type BodyWatch = (decoded: Uint8Array, transferredBytes: number) => void;

const EVENT_STREAM = /^\s*text\/event-stream\s*(?:;|$)/iu;

function isEventStream(headers: LiveHead['headers']): boolean {
    return headers.some(
        ([name, value]) => name.toLowerCase() === 'content-type' && EVENT_STREAM.test(value),
    );
}

/**
 * What watches the body of one hop, or nothing when no one asked or the head is not that of an
 * event stream. Without a port not even the head is put together.
 */
export function bodyWatchOf(
    live: LivePort | undefined,
    headOfHop: () => LiveHead,
): BodyWatch | undefined {
    if (live === undefined) {
        return undefined;
    }

    const head = headOfHop();
    // An interim head, a 100 or a 103, is no response.
    const reader = head.status >= 200 && isEventStream(head.headers) ? live.open(head) : undefined;

    if (reader === undefined) {
        return undefined;
    }

    const events: StreamEvent[] = [];
    const parser = new EventStreamParser(
        (event) => {
            events.push(event);
        },
        live.maxEventBytes,
        {},
        () => {
            reader.oversize();
        },
    );

    return (decoded, transferredBytes) => {
        parser.push(decoded);
        reader.arrived({ transferredBytes, events: events.splice(0) });
    };
}
