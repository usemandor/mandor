import zlib, { constants } from 'node:zlib';
import type { ServerResponse } from 'node:http';

import { afterEach, describe, expect, it } from 'vitest';

import { UnsendableValueError } from '../../src/client/unsendable-value-error.js';
import { dialSse } from '../../src/sse/sse-dial.js';
import {
    openStream,
    startSseServer,
    type SseAnswer,
    type SseServer,
} from '../support/sse-server.js';
import { watchSse } from '../support/sse-watch.js';
import { waitFor } from '../support/wait-for.js';

type Packer = zlib.Gzip | zlib.Deflate | zlib.BrotliCompress | zlib.ZstdCompress;

const servers: SseServer[] = [];

afterEach(async () => {
    await Promise.all(servers.splice(0).map((server) => server.close()));
});

async function started(answer?: SseAnswer): Promise<SseServer> {
    const server = await startSseServer(answer);

    servers.push(server);

    return server;
}

describe('the request for a stream', () => {
    it('is a GET of the address, with what a stream is asked with and what the person wrote', async () => {
        const server = await started();
        const watched = watchSse(`${server.url}?topic=a%20b#top`, {
            headers: { 'X-Team': 'uno' },
        });

        watched.client.open();
        await waitFor(() => {
            expect(watched.client.state).toBe('open');
        });

        const [request] = server.requests;

        expect(request?.method).toBe('GET');
        expect(request?.url).toBe('/events?topic=a%20b');
        expect(request?.headers).toMatchObject({
            accept: 'text/event-stream',
            'cache-control': 'no-cache',
            'x-team': 'uno',
        });
        watched.client.dispose();
    });

    it('opens with headers of a connection it does not write as they came', async () => {
        const server = await started();
        const watched = watchSse(server.url, {
            headers: {
                'Keep-Alive': 'timeout=5',
                Upgrade: 'h2c',
                Expect: '100-continue',
                'Transfer-Encoding': 'chunked',
                'Content-Length': '5',
            },
        });

        watched.client.open();
        await waitFor(() => {
            expect(watched.client.state).toBe('open');
        });

        expect(server.requests[0]?.headers).not.toHaveProperty('expect');
        expect(server.requests[0]?.headers).not.toHaveProperty('content-length');
        watched.client.dispose();
    });

    it('turns the credentials of the address into the header they stand for', async () => {
        const server = await started();
        const dial = dialSse(new URL(server.url.replace('://', '://ana:s3cret@')), {}, undefined);
        const { body } = await dial.response;

        body.on('error', () => undefined);

        expect(server.requests[0]?.headers.authorization).toBe(
            `Basic ${Buffer.from('ana:s3cret').toString('base64')}`,
        );
        await dial.hangUp();
    });

    it('dials nothing with a header that cannot travel', async () => {
        const server = await started();
        const watched = watchSse(server.url, { headers: { 'X-Name': 'a\nb' } });

        expect(() => {
            watched.client.open();
        }).toThrow(UnsendableValueError);
        expect(watched.states).toEqual(['connecting', 'closed']);
        watched.client.dispose();
        expect(server.requests).toEqual([]);
    });

    /** As a websocket does: nothing the person wrote is carried anywhere they did not name. */
    it('follows no redirect', async () => {
        const elsewhere = await started();
        const server = await started((response) => {
            response.writeHead(302, { location: elsewhere.url });
            response.end();
        });
        const watched = watchSse(server.url, { headers: { Authorization: 'Bearer x' } });

        watched.client.open();
        await waitFor(() => {
            expect(watched.closes).toEqual([302]);
        });
        expect(elsewhere.requests).toEqual([]);
    });

    it.each<[string, () => Packer, number]>([
        ['gzip', () => zlib.createGzip(), constants.Z_SYNC_FLUSH],
        ['deflate', () => zlib.createDeflate(), constants.Z_SYNC_FLUSH],
        ['br', () => zlib.createBrotliCompress(), constants.BROTLI_OPERATION_FLUSH],
        ['zstd', () => zlib.createZstdCompress(), constants.ZSTD_e_flush],
    ])('hands over an event packed with %s as it arrives', async (coding, packer, flush) => {
        const packed = packer();

        function serve(response: ServerResponse): void {
            openStream(response, { 'content-encoding': coding });
            packed.pipe(response);
            packed.write('data: first\n\n');
            packed.flush(flush);
        }

        const server = await started(serve);
        const watched = watchSse(server.url);

        watched.client.open();
        // The stream is still open: the event cannot have waited for its end.
        await waitFor(() => {
            expect(watched.messages).toEqual([{ kind: 'text', data: 'first' }]);
        });

        expect(watched.client.state).toBe('open');
        watched.client.dispose();
        packed.destroy();
    });
});
