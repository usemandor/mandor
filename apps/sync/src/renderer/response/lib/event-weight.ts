import type { HeardEvent } from './heard-events.js';

/** An event is text by definition, and the stream that carries it is always UTF-8. */
const ENCODER = new TextEncoder();

/** What an event carries, as the bytes it came in. */
export function eventBytes({ data }: HeardEvent): Uint8Array<ArrayBuffer> {
    return ENCODER.encode(data);
}

/** What an event weighs. */
export function eventBytesOf(event: HeardEvent): number {
    return eventBytes(event).length;
}
