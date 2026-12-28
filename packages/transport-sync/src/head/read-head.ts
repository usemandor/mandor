import { mendHead } from './mend-head.js';

/** What the parser is handed, and the headers as they came when it is not what came. */
export type ReadHead = { through: Buffer; received?: Buffer[] };

/** What the answer of an HTTP/1 server starts with. */
const HTTP_1 = Buffer.from('HTTP/1.');

/** The status line of an interim answer a server may send before the one asked for. */
const CONTINUE = /^HTTP\/1\.[01] 100(?![0-9])/;

/** The bytes of `HTTP/1.1 100 `, all `CONTINUE` needs. */
const STATUS_LINE_START = 13;

const LF = 10;
const CR = 13;

/** Whether the bytes are an HTTP/1 answer, as far as they have arrived. */
function startsAsHttp(bytes: Buffer): boolean {
    const length = Math.min(bytes.length, HTTP_1.length);

    return bytes.subarray(0, length).equals(HTTP_1.subarray(0, length));
}

/** Past the blank line that closes the head at the start of `bytes`, or nothing while it has not come. */
function headEnd(bytes: Buffer): number | undefined {
    for (let at = bytes.indexOf(LF); at !== -1; at = bytes.indexOf(LF, at + 1)) {
        const next = bytes[at + 1] === CR ? at + 2 : at + 1;

        if (bytes[next] === LF) {
            return next + 1;
        }
    }

    return undefined;
}

/** The head that ends at `end`, mended if it has to be, with whatever body came after it. */
function handedOver(bytes: Buffer, end: number): ReadHead {
    const mended = mendHead(bytes.subarray(0, end));

    return mended === undefined
        ? { through: bytes }
        : { through: Buffer.concat([mended.head, bytes.subarray(end)]), received: mended.received };
}

/**
 * What the parser is handed of the bytes a server has sent, or nothing while the head of its
 * answer is not whole. A `100 Continue` is read past, asked for or not (RFC 9110 §15.2). Bytes
 * that are no HTTP go through at once, and a sound head with its body, never copied.
 */
export function readHead(bytes: Buffer): ReadHead | undefined {
    let rest = bytes;

    while (startsAsHttp(rest)) {
        const end = headEnd(rest);

        if (end === undefined) {
            return undefined;
        }

        if (!CONTINUE.test(rest.toString('latin1', 0, STATUS_LINE_START))) {
            return handedOver(rest, end);
        }

        rest = rest.subarray(end);
    }

    return { through: rest };
}
