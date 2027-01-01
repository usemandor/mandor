import type { handleUnaryCall } from '@grpc/grpc-js';
import { describe, expect, it, vi } from 'vitest';

import { startProxy } from '../support/connect-proxy.js';
import type { Msg } from '../support/echo-contract.js';
import { startEchoServer } from '../support/echo-server.js';
import { runCall } from '../support/run-call.js';
import { started } from '../support/started.js';

const unary: handleUnaryCall<Msg, Msg> = (call, done) => {
    done(null, call.request);
};

async function callThrough(url: string, proxy: string) {
    const run = runCall('Unary', { url, proxy: { url: proxy } });

    run.call.send('{}');

    return run.end;
}

describe('a call through a proxy', () => {
    it('crosses the proxy of the request with its credentials', async () => {
        const server = await started(startEchoServer({ Unary: unary }));
        const proxy = await started(startProxy());
        const address = proxy.url.replace('//', '//ana:p%40ss@');

        expect(await callThrough(server.url, address)).toMatchObject({ code: 0 });
        expect(proxy.asked.map((request) => request.url)).toEqual([
            `127.0.0.1:${String(server.port)}`,
        ]);
        expect(proxy.asked[0]?.headers['proxy-authorization']).toBe(
            `Basic ${Buffer.from('ana:p@ss').toString('base64')}`,
        );
    });

    it('says the proxy is what failed when it refuses or is not there', async () => {
        const proxy = await started(startProxy(407));
        const url = 'grpc://127.0.0.1:1';
        const address = proxy.url.replace('//', '//ana:hush@');
        // The library writes a line of its own about each proxy that fails.
        const written = vi.spyOn(console, 'error').mockImplementation(() => undefined);

        try {
            expect(await callThrough(url, address)).toMatchObject({
                source: 'client',
                failure: 'proxy',
            });
            expect(await callThrough(url, 'http://127.0.0.1:1')).toMatchObject({
                failure: 'proxy',
            });
            expect(written).toHaveBeenCalled();
            expect(written.mock.calls.flat().join(' ')).not.toContain('hush');
        } finally {
            written.mockRestore();
        }
    });

    it('refuses a proxy the library cannot cross', () => {
        const proxy = { url: 'socks5://127.0.0.1:1' };

        expect(() => runCall('Unary', { url: 'grpc://127.0.0.1:1', proxy })).toThrow(
            'gRPC crosses only an http:// proxy, not a socks5: one',
        );
    });

    it('never takes a proxy from the environment', async () => {
        const server = await started(startEchoServer({ Unary: unary }));
        const before = process.env['https_proxy'];

        process.env['https_proxy'] = 'http://127.0.0.1:1';

        try {
            const run = runCall('Unary', { url: server.url });

            run.call.send('{}');

            expect(await run.end).toMatchObject({ code: 0 });
        } finally {
            if (before === undefined) {
                delete process.env['https_proxy'];
            } else {
                process.env['https_proxy'] = before;
            }
        }
    });
});
