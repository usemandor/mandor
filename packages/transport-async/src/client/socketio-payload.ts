import type { AsyncClientSend } from './async-client.js';

declare global {
    // Only an interface adds to the one the runtime declares.
    // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
    interface JSON {
        /** A piece of JSON that `stringify` writes as it is, never read into a value. */
        rawJSON(text: string): unknown;
        /** The reviver also reads each primitive as it was written. */
        parse(
            text: string,
            reviver: (key: string, value: unknown, context: { source: string }) => unknown,
        ): unknown;
    }
}

/** A number a double cannot hold, or would write another way, stays as the person wrote it. */
function asWritten(_key: string, value: unknown, { source }: { source: string }): unknown {
    return typeof value === 'number' && String(value) !== source ? JSON.rawJSON(source) : value;
}

/**
 * What an emission puts on the wire. The window hands over text; when it was written as JSON
 * the server expects the value that text spells, as any other Socket.IO client sends it, and
 * not the string that spells it. Text that does not read as JSON leaves as the text it is:
 * nothing blocks the person, and a broken payload is a legitimate thing to send.
 */
export function emittedPayload(data: string | Uint8Array, send: AsyncClientSend): unknown {
    // Socket.IO tells bytes from a value by their class: a `Buffer` over them, not a copy.
    if (typeof data !== 'string') {
        return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    }

    if (send.json !== true) {
        return data;
    }

    try {
        return JSON.parse(data, asWritten);
    } catch {
        return data;
    }
}

/**
 * Whether an emission carries no argument: nothing written, or a JSON payload that is all space.
 * Spaces written as text are the text, and leave as they are.
 */
export function emitsNothing(
    data: string | Uint8Array,
    send: Pick<AsyncClientSend, 'json'>,
): boolean {
    if (typeof data !== 'string') {
        return data.length === 0;
    }

    return (send.json === true ? data.trim() : data) === '';
}

/** The arguments of an emission: none for a blank message, the one payload for any other. */
export function emittedArguments(data: string | Uint8Array, send: AsyncClientSend): unknown[] {
    return emitsNothing(data, send) ? [] : [emittedPayload(data, send)];
}
