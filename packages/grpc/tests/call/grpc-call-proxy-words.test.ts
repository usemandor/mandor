import { describe, expect, it } from 'vitest';

import { startProxy } from '../support/connect-proxy.js';
import { startTcpServer } from '../support/raw-server.js';
import { runCall } from '../support/run-call.js';
import { started } from '../support/started.js';

async function endThrough(proxy: string) {
    const run = runCall('Unary', { url: 'grpc://127.0.0.1:1', proxy: { url: proxy } });

    run.call.send('{}');

    return run.end;
}

function hostOf(url: string): string {
    return new URL(url).host;
}

describe('what is told of a proxy that fails', () => {
    it('asks for credentials on a 407, without repeating the ones it had', async () => {
        const proxy = await started(startProxy(407));
        const end = await endThrough(proxy.url.replace('//', '//ana:hush@'));

        expect(end).toMatchObject({
            code: 14,
            source: 'client',
            failure: 'proxy-auth',
            message: `the proxy ${hostOf(proxy.url)} answered 407`,
        });
        expect(JSON.stringify(end)).not.toContain('hush');
    });

    it('says which status any other refusal had', async () => {
        const proxy = await started(startProxy(502));

        expect(await endThrough(proxy.url)).toMatchObject({
            failure: 'proxy',
            message: `the proxy ${hostOf(proxy.url)} answered 502`,
        });
    });

    it('says why a proxy could not be reached', async () => {
        expect(await endThrough('http://ana:hush@127.0.0.1:1')).toMatchObject({
            failure: 'proxy',
            message: 'the proxy 127.0.0.1:1 failed: connect ECONNREFUSED 127.0.0.1:1',
        });
    });

    it('says a proxy that closes without answering did so', async () => {
        const proxy = await started(
            startTcpServer((socket) => {
                socket.once('data', () => {
                    socket.end();
                });
            }),
        );
        const port = String(proxy.port);

        expect(await endThrough(`http://127.0.0.1:${port}`)).toMatchObject({
            failure: 'proxy',
            message: `the proxy 127.0.0.1:${port} failed: socket hang up`,
        });
    });

    it('names a proxy whose name does not resolve', async () => {
        const end = await endThrough('http://nowhere.invalid:3128');

        expect(end).toMatchObject({ failure: 'proxy' });
        expect(end.message).toMatch(/^the proxy nowhere\.invalid:3128 failed: \S/);
    });
});
