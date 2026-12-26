import type { Dispatcher } from 'undici';

/** The response head as it crossed the wire: raw order, repeated names kept apart. */
export type RawResponseHead = {
    status: number;
    statusText: string;
    headers: [string, string][];
};

type RawHeaders = Dispatcher.DispatchController['rawHeaders'];

type HeaderPairs = readonly (readonly [string, string])[];

/**
 * An HTTP/1.1 head with one char per byte, kept beside the head read as text: a Digest answer
 * hashes the bytes the server sent. `node:http2` already hands its values over that way.
 */
const bytesOfHead = new WeakMap<HeaderPairs, HeaderPairs>();

/** What the handler reads of the controller undici hands it: the header list as it crossed. */
type HeadController = Pick<Dispatcher.DispatchController, 'rawHeaders'>;

/** HTTP/1.1 hands the head over as the flat `name, value` list that crossed the socket. */
function pairsOfList(
    raw: readonly (Buffer | string)[],
    encoding: 'utf8' | 'latin1',
): [string, string][] {
    const pairs: [string, string][] = [];

    for (let index = 0; index + 1 < raw.length; index += 2) {
        const [name, value] = [raw[index], raw[index + 1]];

        pairs.push([
            String(name),
            Buffer.isBuffer(value) ? value.toString(encoding) : String(value),
        ]);
    }

    return pairs;
}

/**
 * HTTP/2 hands it over as the record `node:http2` built: names already lowercase, a repeated
 * header (`set-cookie`) as a list of values. Each value becomes a pair, in the record's order.
 */
function pairsOfRecord(raw: object): [string, string][] {
    return Object.entries(raw).flatMap(([name, value]: [string, unknown]) => {
        const values: readonly unknown[] = Array.isArray(value) ? value : [value];

        return values
            .filter((one) => typeof one === 'string')
            .map((one): [string, string] => [name, one]);
    });
}

/**
 * Undici 8 names the headers in `onResponseStart` and hands the values over on the controller,
 * as `rawHeaders`: a flat list over HTTP/1.1, the record `node:http2` built over h2. Read as one
 * of them alone, every h2 answer lost its headers, and with them the `content-encoding` that
 * says how to read its body. An absent head means there is nothing to repeat, so no headers.
 */
function pairsOf(raw: RawHeaders): [string, string][] {
    if (Array.isArray(raw)) {
        const pairs = pairsOfList(raw, 'utf8');

        bytesOfHead.set(pairs, pairsOfList(raw, 'latin1'));

        return pairs;
    }

    return typeof raw === 'object' && raw !== null ? pairsOfRecord(raw) : [];
}

/** The headers of a response with one char per byte, when they were read as text. */
export function headerBytesOf(headers: HeaderPairs): HeaderPairs {
    return bytesOfHead.get(headers) ?? headers;
}

/** The head of one response, and the error it died with if it never finished. */
export class RawResponseHandler {
    head: RawResponseHead = { status: 0, statusText: '', headers: [] };
    error: Error | undefined;

    onResponseStart(
        controller: HeadController,
        status: number,
        _names: unknown,
        statusMessage?: string,
    ): boolean {
        this.head = {
            status,
            statusText: statusMessage ?? '',
            headers: pairsOf(controller.rawHeaders),
        };

        return true;
    }

    onResponseEnd(): boolean {
        return true;
    }

    onResponseError(_controller: HeadController, error: Error): boolean {
        this.error = error;

        return true;
    }
}
