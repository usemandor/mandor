import type { WsMessage } from './ws-message.js';
import { writtenNumberOf } from './written-numbers.js';

/**
 * What an event carried as its arguments. When the server asks for an answer the protocol adds
 * its callback as the last one: that is the way to answer, not data of the event.
 */
export function argumentsOf(raw: unknown[]): unknown[] {
    if (typeof raw.at(-1) === 'function') {
        return raw.slice(0, -1);
    }

    return raw;
}

/**
 * The arguments of an event or of an answer, as the frame the timeline reports. One argument
 * travels as it came: a string as text, bytes as binary, anything already parsed serialized back
 * to text. Any other count is the list of them, and says how many there were, so an event with
 * no data does not read as one whose data got lost. Nothing is dropped: none of it can be
 * circular, it crossed the wire.
 */
export function messageOf(args: unknown[]): WsMessage {
    if (args.length === 1) {
        return singleOf(args[0]);
    }

    return listOf(args);
}

/** None or several: the list of them as text, and how many there were. */
function listOf(args: unknown[]): WsMessage {
    if (args.length === 0) {
        return { kind: 'text', data: '', args: 0 };
    }

    return { kind: 'text', data: JSON.stringify(args.map(shown)), args: args.length };
}

function singleOf(payload: unknown): WsMessage {
    if (typeof payload === 'string') {
        const written = writtenNumberOf(payload);

        return written === undefined ? textOf(payload) : { kind: 'text', data: written };
    }

    if (payload instanceof Uint8Array) {
        return { kind: 'binary', data: new Uint8Array(payload) };
    }

    return { kind: 'text', data: JSON.stringify(shown(payload)) };
}

/** Whether a string reads as a number, a boolean, a null or a quoted string of JSON. */
function readsAsPrimitive(text: string): boolean {
    if (/^\s*[[{]/u.test(text)) {
        return false;
    }

    try {
        JSON.parse(text);

        return true;
    } catch {
        return false;
    }
}

/** A string the server emitted, marked when its text alone would read as something else. */
function textOf(data: string): WsMessage {
    return { kind: 'text', data, ...(readsAsPrimitive(data) ? { asString: true } : {}) };
}

/**
 * A value as the timeline writes it, at any depth. Bytes are told by their size: the frame is
 * text, and bytes written as they are would be a list of numbers four times their size. A number
 * the server wrote in a way a double would lose goes back as it travelled.
 */
export function shown(value: unknown): unknown {
    if (value instanceof Uint8Array) {
        return `[binary · ${String(value.byteLength)} bytes]`;
    }

    if (Array.isArray(value)) {
        return value.map(shown);
    }

    const written = writtenNumberOf(value);

    if (written !== undefined) {
        return JSON.rawJSON(written);
    }

    if (typeof value === 'object' && value !== null) {
        return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, shown(each)]));
    }

    return value;
}

function bytesWithin(value: unknown): number {
    if (value instanceof Uint8Array) {
        return value.byteLength;
    }

    const within = typeof value === 'object' && value !== null ? Object.values(value) : [];

    return within.reduce<number>((total, each) => total + bytesWithin(each), 0);
}

/** What an event weighed as it arrived: its text, and the bytes the text only tells the size of. */
export function arrivedSizeOf(message: WsMessage, args: unknown[]): number {
    const told = message.data instanceof Uint8Array ? 0 : bytesWithin(args);

    return Buffer.byteLength(message.data) + told;
}
