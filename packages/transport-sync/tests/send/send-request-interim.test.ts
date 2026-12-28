import https from 'node:https';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';

import { sendRequest } from '../../src/send/send-request.js';
import type { SyncResponse } from '../../src/response/sync-response.js';
import { request } from '../support/cookie-fixtures.js';
import { type RawServer, startRawServer } from '../support/raw-server.js';

let server: RawServer | undefined;

afterEach(async () => {
    await server?.close();
    server = undefined;
});

const CONTINUE = 'HTTP/1.1 100 Continue\r\n\r\n';
const OK = 'HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok';

async function answeredBy(...writes: string[]): Promise<SyncResponse> {
    server = await startRawServer(...writes);

    return sendRequest(request(server.url), new AbortController().signal);
}

function textOf(response: SyncResponse): string {
    return response.body.kind === 'inline' ? new TextDecoder().decode(response.body.bytes) : '';
}

describe('a 100 Continue nobody asked for', () => {
    it.each([
        ['in one write with the answer', [CONTINUE + OK]],
        ['in a write of its own', [CONTINUE, OK]],
        ['cut in the middle', ['HTTP/1.1 100 Con', `tinue\r\n\r\n${OK}`]],
        ['twice', [CONTINUE, CONTINUE + OK]],
        ['with a header', [`HTTP/1.1 100 Continue\r\nServer: x\r\n\r\n${OK}`]],
    ])('is read past when it comes %s', async (_how, writes) => {
        const response = await answeredBy(...writes);

        expect(response.status).toBe(200);
        expect(textOf(response)).toBe('ok');
        expect(response.headers).toEqual([
            ['Content-Length', '2'],
            ['Connection', 'close'],
        ]);
    });

    it('says the connection closed when no answer follows it', async () => {
        await expect(answeredBy(CONTINUE)).rejects.toMatchObject({ reason: 'closed' });
    });

    it('is read past over TLS too', async () => {
        const pem = (name: string): Buffer =>
            readFileSync(new URL(`../support/tls/${name}`, import.meta.url));
        const secure = https.createServer(
            { key: pem('key.pem'), cert: pem('cert.pem') },
            (_request, response) => {
                response.writeContinue();
                response.end('ok');
            },
        );

        await new Promise<void>((resolve) => {
            secure.listen(0, '127.0.0.1', resolve);
        });

        const url = `https://127.0.0.1:${String((secure.address() as AddressInfo).port)}/`;
        const response = await sendRequest(request(url), new AbortController().signal);

        secure.close();

        expect(response.status).toBe(200);
        expect(textOf(response)).toBe('ok');
    });
});
