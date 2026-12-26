import type { ServerResponse } from 'node:http';
import { brotliCompressSync, deflateRawSync, deflateSync, gzipSync } from 'node:zlib';

import { afterEach, describe, expect, it } from 'vitest';

import { closeServers, MAX_BYTES, NEVER, parsed, payload, senderOf, serve } from './send-server.js';

afterEach(closeServers);

describe('a request of a script, beside a send', () => {
    function ok(response: ServerResponse): void {
        response.end('ok');
    }

    it('carries the body a GET was given', async () => {
        const { origin, hits } = await serve((_request, response) => {
            ok(response);
        });
        const reply = parsed(await senderOf()(payload(origin, { body: '{"a":1}' }), NEVER));

        expect(reply).toMatchObject({ ok: true, text: 'ok' });
        expect(hits[0]).toMatchObject({ method: 'GET', body: '{"a":1}' });
    });

    it('goes out with its method in upper case', async () => {
        const { origin, hits } = await serve((_request, response) => {
            ok(response);
        });
        const reply = parsed(await senderOf()(payload(origin, { method: 'patch' }), NEVER));

        expect(reply).toMatchObject({ ok: true, status: 200 });
        expect(hits[0]?.method).toBe('PATCH');
    });

    it('turns the user and password of the url into a Basic authorization', async () => {
        const { origin, hits } = await serve((_request, response) => {
            ok(response);
        });
        const url = origin.replace('//', '//ana:cla%40ve@');

        expect(parsed(await senderOf()(payload(url), NEVER))).toMatchObject({ ok: true });
        expect(hits[0]?.headers.authorization).toBe(
            `Basic ${Buffer.from('ana:cla@ve').toString('base64')}`,
        );
    });

    it('takes a header value with a line break after it, without the break', async () => {
        const { origin, hits } = await serve((_request, response) => {
            ok(response);
        });
        const headers = [{ name: 'Authorization', value: 'Bearer abc\n' }];

        expect(parsed(await senderOf()(payload(origin, { headers }), NEVER))).toMatchObject({
            ok: true,
        });
        expect(hits[0]?.headers.authorization).toBe('Bearer abc');
    });

    it.each([600, 999])('reads the answer of a server that says %i', async (status) => {
        const { origin } = await serve((_request, response) => {
            response.writeHead(status);
            response.end('said');
        });

        expect(parsed(await senderOf()(payload(origin), NEVER))).toMatchObject({
            ok: true,
            status,
            text: 'said',
        });
    });

    it('reads the text of an answer with the charset it declares', async () => {
        const { origin } = await serve((_request, response) => {
            response.writeHead(200, { 'content-type': 'text/plain; charset="ISO-8859-1"' });
            response.end(Buffer.from('señal', 'latin1'));
        });

        expect(parsed(await senderOf()(payload(origin), NEVER))).toMatchObject({ text: 'señal' });
    });

    it.each([
        ['gzip', gzipSync('packed')],
        ['deflate', deflateSync('packed')],
        ['deflate', deflateRawSync('packed')],
        ['br', brotliCompressSync('packed')],
    ])('undoes the %s of an answer', async (coding, packed) => {
        const { origin } = await serve((_request, response) => {
            response.writeHead(200, { 'content-encoding': coding });
            response.end(packed);
        });

        expect(parsed(await senderOf()(payload(origin), NEVER))).toMatchObject({ text: 'packed' });
    });

    it('holds what an answer unpacks to under the same limit', async () => {
        const { origin } = await serve((_request, response) => {
            response.writeHead(200, { 'content-encoding': 'gzip' });
            response.end(gzipSync(Buffer.alloc(MAX_BYTES + 1)));
        });
        const reply = parsed(await senderOf()(payload(origin), NEVER));

        expect(reply).toMatchObject({ ok: false });
        expect(String(reply['message'])).toContain('larger than 3 MB');
    });

    it('does not repeat the password of its url when it fails', async () => {
        const reply = await senderOf()(payload('http://ana:CLAVE-secreta@127.0.0.1:1/'), NEVER);

        expect(parsed(reply)).toMatchObject({ ok: false });
        expect(reply).not.toContain('CLAVE-secreta');
    });
});
