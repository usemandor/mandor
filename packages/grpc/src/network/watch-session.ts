import type { ClientHttp2Session } from 'node:http2';

import { opensslWords } from './openssl-words.js';

export type SessionDrop = { reason: 'goaway' | 'lost'; message: string };

/** The error codes of HTTP/2, each at its number. */
const CODES: readonly string[] = [
    'NO_ERROR',
    'PROTOCOL_ERROR',
    'INTERNAL_ERROR',
    'FLOW_CONTROL_ERROR',
    'SETTINGS_TIMEOUT',
    'STREAM_CLOSED',
    'FRAME_SIZE_ERROR',
    'REFUSED_STREAM',
    'CANCEL',
    'COMPRESSION_ERROR',
    'CONNECT_ERROR',
    'ENHANCE_YOUR_CALM',
    'INADEQUATE_SECURITY',
    'HTTP_1_1_REQUIRED',
];

/** What the server said as it sent its GOAWAY. */
function goawayWords(code: number, data: Buffer | undefined): string {
    const said = data === undefined || data.length === 0 ? '' : ` "${data.toString()}"`;

    return `The server closed the connection: GOAWAY ${CODES[code] ?? String(code)}${said}`;
}

/**
 * Tells that a connection takes no more calls, as soon as the server says so or the socket goes.
 * It may tell more than once: the first is the one that says why.
 */
export function watchSession(session: ClientHttp2Session, drop: (drop: SessionDrop) => void): void {
    session.once('goaway', (code: number, _lastStream: number, data?: Buffer) => {
        drop({ reason: 'goaway', message: goawayWords(code, data) });
    });
    session.once('error', (error: Error) => {
        drop({ reason: 'lost', message: opensslWords(error.message) });
    });
    session.once('close', () => {
        drop({ reason: 'lost', message: 'The connection was closed' });
    });
}
