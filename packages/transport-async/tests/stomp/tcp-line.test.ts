import { once } from 'node:events';
import net from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import type { WsClientOptions } from '../../src/client/dial-options-of.js';
import type { StompLine } from '../../src/stomp/stomp-line.js';
import { tcpLine } from '../../src/stomp/tcp-line.js';
import {
    closer,
    listening,
    startRefusingProxy,
    type Closable,
} from '../support/network-servers.js';
import { waitFor } from '../support/wait-for.js';

const servers: Closable[] = [];
const lines: StompLine[] = [];

afterEach(async () => {
    lines.splice(0).forEach((line) => {
        line.dispose();
    });
    await Promise.all(servers.splice(0).map((server) => server.close()));
});

function dial(url: string, options: WsClientOptions = {}) {
    const seen = { opened: 0, closes: [] as number[] };
    const line = tcpLine(
        new URL(url),
        {
            onOpen: () => {
                seen.opened += 1;
            },
            onBytes: () => undefined,
            onError: () => undefined,
            onClose: (code) => seen.closes.push(code),
        },
        options,
    );

    lines.push(line);

    return { line, seen };
}

describe('a bare socket line', () => {
    it('has heard nothing before its socket is dialled', () => {
        const { line } = dial('stomp://127.0.0.1:1');

        expect(line.received()).toBe(0);
    });

    it.each([
        ['stomp:', 61613],
        ['stomps:', 61614],
    ])('dials the port of %s when the address writes none', async (scheme, port) => {
        const proxy = await startRefusingProxy();

        servers.push(proxy);
        dial(`${scheme}//broker.invalid`, { proxy: { url: proxy.url } });

        await waitFor(() => {
            expect(proxy.targets).toEqual([`broker.invalid:${String(port)}`]);
        });
    });

    it('cuts a server that never answers a goodbye', async () => {
        const raw = net.createServer({ allowHalfOpen: true }, (socket) => {
            socket.on('error', () => undefined);
            socket.resume();
        });
        const close = closer(raw);
        const port = await listening(raw);

        servers.push({ close });

        const taken = once(raw, 'connection');
        const { line, seen } = dial(`stomp://127.0.0.1:${String(port)}`);

        await waitFor(() => {
            expect(seen.opened).toBe(1);
        });
        await taken;
        line.close();

        await waitFor(() => {
            expect(seen.closes).toEqual([1000]);
        });
    });
});
