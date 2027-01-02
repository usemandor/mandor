import { randomUUID } from 'node:crypto';

/**
 * What a frame carries in the place of a number the client must not read into a double: a string
 * only this run of the app writes, so no server can send one by chance.
 */
const MARK = `\u{e000}${randomUUID().slice(0, 8)}:`;

/**
 * Whether a frame may spell a number that a double would write another way: sixteen digits, a
 * fraction ending in zero, an exponent, a tiny fraction or a negative zero. Most frames hold
 * none of these and reach the parser untouched.
 */
const SUSPECT =
    /[[,:]\s*(?:-0(?![\d.eE])|-?(?:[\d.]{16}|\d+\.\d*0(?!\d)|\d+(?:\.\d+)?[eE]|0\.000000))/u;

/** A string, to be stepped over, or a number as JSON writes one. */
const TOKEN = /"[^"\\]*(?:\\.[^"\\]*)*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/gu;

/** What comes before the JSON of a packet: its type, its attachments, its namespace, its ack. */
const HEADER = /^\d(?:\d+-)?(?:\/[^,]*,)?\d*/u;

/** The part of a parser a socket hands every frame to. */
type FrameDecoder = { add: (chunk: unknown) => void };

/** The frame with every number a double would rewrite turned into its text, marked. */
export function markWrittenNumbers(frame: string): string {
    if (!SUSPECT.test(frame)) {
        return frame;
    }

    const head = HEADER.exec(frame)?.[0].length ?? 0;

    return frame.slice(0, head) + frame.slice(head).replace(TOKEN, marked);
}

function marked(token: string): string {
    if (token.startsWith('"') || String(Number(token)) === token) {
        return token;
    }

    return JSON.stringify(`${MARK}${token}`);
}

/** The text of the number a value stands for; nothing for any other value. */
export function writtenNumberOf(value: unknown): string | undefined {
    if (typeof value !== 'string' || !value.startsWith(MARK)) {
        return undefined;
    }

    return value.slice(MARK.length);
}

/**
 * Makes the client of either version keep the numbers of its server: each text frame is marked
 * on its way to the parser, which is left to read it as it reads any other.
 */
export function keepWrittenNumbers(manager: object): void {
    // The typings of the v4 client keep it to itself; both versions hand it every frame.
    const decoder = Reflect.get(manager, 'decoder') as FrameDecoder;
    const add = decoder.add.bind(decoder);

    decoder.add = (chunk) => {
        add(typeof chunk === 'string' ? markWrittenNumbers(chunk) : chunk);
    };
}
