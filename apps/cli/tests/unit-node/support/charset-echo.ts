import type { ServerResponse } from 'node:http';

/** The charsets echoed, by the label their type declares. */
const ENCODINGS = { 'iso-8859-1': 'latin1', 'utf-16le': 'utf16le' } as const;

/** Echoes a key in a charset where a search of the bytes does not find it. */
export function echoIn(charset: keyof typeof ENCODINGS, n: string) {
    return (response: ServerResponse, key: string) => {
        response.writeHead(200, { 'content-type': `application/json; charset=${charset}` });
        response.end(Buffer.from(JSON.stringify({ n, seen: key }), ENCODINGS[charset]));
    };
}
