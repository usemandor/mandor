// What a refused handshake leaves behind: `hear-refusal.ts`, `handshake-refused-error.ts`,
// `http-answer-text.ts`, `server-answer.ts` and `error-chain.ts`, against real servers.
import { createServer } from 'node:http';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { closer, listening, startTunnelProxy, type Closable } from '../support/network-servers.js';
import { startRefusingServer } from '../support/refusing-server.js';
import { watchWsClient, type WsClientWatch } from '../support/ws-client-watch.js';

const TOKEN_EXPIRED = '{"error":"token vencido"}';

describe('a websocket handshake the server answers with plain HTTP', () => {
    const open: Closable[] = [];

    afterEach(async () => {
        await Promise.all(open.splice(0).map((server) => server.close()));
    });

    async function refused(url: string): Promise<{ watched: WsClientWatch; error: Error }> {
        const watched = watchWsClient(url);

        watched.client.open();
        // Longer than the wait for the body of a refusal that never ends.
        await vi.waitFor(
            () => {
                expect(watched.errors).toHaveLength(1);
            },
            { timeout: 5000 },
        );
        await watched.closed;

        const [error = new Error('no error')] = watched.errors;

        return { watched, error };
    }

    async function serving(refusal: Parameters<typeof startRefusingServer>[0]): Promise<string> {
        const server = await startRefusingServer(refusal);

        open.push(server);

        return server.wsUrl;
    }

    it('tells the status, the headers and the body of the answer', async () => {
        const url = await serving({
            status: 401,
            headers: { 'x-request-id': 'r-1' },
            body: TOKEN_EXPIRED,
        });

        const { error } = await refused(url);

        expect(error.message).toBe('Unexpected server response: 401');
        expect(error).toHaveProperty(
            'answer',
            expect.stringMatching(
                /^HTTP 401 Unauthorized\n(.+\n)*x-request-id: r-1\n(.+\n)*\n\{"error":"token vencido"\}$/u,
            ),
        );
    });

    it('leaves no line open with a server that would keep it', async () => {
        const server = createServer((_request, response) => {
            response.writeHead(401, { connection: 'keep-alive' }).end(TOKEN_EXPIRED);
        });
        const lines = new Set<unknown>();

        server.keepAliveTimeout = 60_000;
        server.on('connection', (line) => {
            lines.add(line);
            line.once('close', () => lines.delete(line));
        });

        const port = await listening(server);

        open.push({ close: closer(server) });

        const { error } = await refused(`ws://127.0.0.1:${String(port)}`);

        expect(error.message).toBe('Unexpected server response: 401');
        await vi.waitFor(() => {
            expect(lines.size).toBe(0);
        });
    });

    it('tells where a redirect points', async () => {
        const url = await serving({ status: 302, headers: { Location: 'https://example.test/x' } });

        const { error } = await refused(url);

        expect(error).toHaveProperty(
            'answer',
            expect.stringContaining('\nLocation: https://example.test/x'),
        );
    });

    it('keeps only the start of a long body', async () => {
        const url = await serving({ status: 500, body: 'a'.repeat(100_000) });

        const { error } = await refused(url);
        const answer = (error as Error & { answer: string }).answer;

        expect(answer).toContain('a'.repeat(8192));
        expect(answer.length).toBeLessThan(8192 + 300);
    });

    it('does not wait for ever for a body that never ends', async () => {
        const url = await serving({ status: 503, body: 'en obras', endless: true });

        const { error } = await refused(url);

        expect(error).toHaveProperty('answer', expect.stringContaining('en obras'));
    });

    it('tells the answer of a server reached through a proxy', async () => {
        const proxy = await startTunnelProxy();
        const url = await serving({ status: 401, body: TOKEN_EXPIRED });

        open.push(proxy);
        const watched = watchWsClient(url, { proxy: { url: proxy.url } });

        watched.client.open();
        await watched.closed;

        expect(watched.errors[0]).toHaveProperty('answer', expect.stringContaining(TOKEN_EXPIRED));
    });

    it('tells the answer of a proxy that turns the tunnel down', async () => {
        const proxy = await startRefusingServer({
            status: 407,
            headers: { 'proxy-authenticate': 'Basic' },
            body: 'sin credenciales',
        });

        open.push(proxy);
        const watched = watchWsClient('ws://example.test/', { proxy: { url: proxy.url } });

        watched.client.open();
        await watched.closed;

        expect(watched.errors[0]).toHaveProperty(
            'answer',
            expect.stringMatching(/^HTTP 407 [^\n]*\n(.+\n)*\nsin credenciales$/u),
        );
    });
});
