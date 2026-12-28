import { afterEach, describe, expect, it } from 'vitest';

import { headerBytesOf } from '../../src/send/response-handler.js';
import { sendRequest } from '../../src/send/send-request.js';
import type { SyncResponse } from '../../src/response/sync-response.js';
import { request } from '../support/cookie-fixtures.js';
import { type RawServer, startRawServer } from '../support/raw-server.js';

let server: RawServer | undefined;

afterEach(async () => {
    await server?.close();
    server = undefined;
});

async function answeredBy(...writes: (Buffer | string)[]): Promise<SyncResponse> {
    server = await startRawServer(...writes);

    return sendRequest(request(server.url), new AbortController().signal);
}

function head(...lines: string[]): string {
    return ['HTTP/1.1 200 OK', ...lines, '', ''].join('\r\n');
}

function textOf(response: SyncResponse): string {
    return response.body.kind === 'inline' ? new TextDecoder().decode(response.body.bytes) : '';
}

describe('a server that writes its head carelessly', () => {
    it('is read by its chunks when it also gives a length, showing both headers', async () => {
        const response = await answeredBy(
            head('Transfer-Encoding: chunked', 'Content-Length: 99') + '2\r\nab\r\n0\r\n\r\n',
        );

        expect(textOf(response)).toBe('ab');
        expect(response.headers).toEqual([
            ['Transfer-Encoding', 'chunked'],
            ['Content-Length', '99'],
        ]);
    });

    it('is read when it gives one length twice, showing both', async () => {
        const response = await answeredBy(head('Content-Length: 3', 'content-length: 3') + 'abc');

        expect(textOf(response)).toBe('abc');
        expect(response.headers).toEqual([
            ['Content-Length', '3'],
            ['content-length', '3'],
        ]);
    });

    it('is still refused when the two lengths differ', async () => {
        const sent = answeredBy(head('Content-Length: 3', 'Content-Length: 4') + 'abcd');

        await expect(sent).rejects.toMatchObject({ name: 'SyncSendError' });
    });

    it.each([
        [
            'ends its lines with a bare LF',
            'HTTP/1.1 200 OK\nX-A: uno\nContent-Length: 2\n\n',
            'uno',
        ],
        ['folds a header', head('X-A: uno', ' \tdos', 'Content-Length: 2'), 'uno dos'],
        ['puts a space before the colon', head('X-A : uno', 'Content-Length: 2'), 'uno'],
        ['puts a control character in a value', head('X-A: a\x01b', 'Content-Length: 2'), 'a\x01b'],
    ])('is read when it %s', async (_how, written, value) => {
        const response = await answeredBy(`${written}ok`);

        expect(response.status).toBe(200);
        expect(textOf(response)).toBe('ok');
        expect(response.headers).toEqual([
            ['X-A', value],
            ['Content-Length', '2'],
        ]);
    });

    it('keeps the bytes of a value it mends around', async () => {
        const written = Buffer.concat([
            Buffer.from('HTTP/1.1 200 OK\nX-N: ñ '),
            Buffer.from([0xa0]),
            Buffer.from('\nContent-Length: 2\n\nok'),
        ]);
        const response = await answeredBy(written);

        expect(headerBytesOf(response.headers)[0]).toEqual(['X-N', 'Ã± \xa0']);
    });

    it('is read when its head comes in pieces', async () => {
        const response = await answeredBy('HTTP/1.1 200 OK\nContent-', 'Length: 2\n', '\nok');

        expect(textOf(response)).toBe('ok');
    });
});
