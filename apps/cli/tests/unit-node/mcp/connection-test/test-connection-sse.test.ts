// The tool of `test-connection-tool.ts` over Server-Sent Events: events by name or by number,
// their contracts, and nothing to send.
import { readConnection } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import {
    openStream,
    type SseServer,
    startSseServer,
} from '../../../../../../packages/transport-async/tests/support/sse-server.js';
import {
    type ConnectionFixture,
    startConnectionFixture,
} from '../../support/connection-fixture.js';

const STREAM = [
    'event: price\nid: 7\ndata: {"amount":12}\n\n',
    'data: {"kind":"notice"}\n\n',
    'event: price\nid: 8\ndata: {"amount":"free"}\n\n',
].join('');

let fixture: ConnectionFixture;
let server: SseServer;

beforeEach(async () => {
    fixture = await startConnectionFixture();
    server = await startSseServer((response) => {
        openStream(response);
        response.write(STREAM);
    });
    await fixture.connection('news', { transport: 'sse', url: server.url });
});

afterEach(async () => {
    await fixture.stop();
    await server.close();
});

describe('a test of a stream of server-sent events', () => {
    it('passes with a stream that ends, and not with one that is cut', async () => {
        const ended = fixture.test({ id: 'chat/news', waitFor: { messages: 9 }, strict: false });

        await vi.waitFor(() => {
            expect(server.responses).toHaveLength(1);
        });
        server.responses[0]?.end();
        await expect(ended).resolves.toMatchObject({ ended: 'closed', closure: { code: 200 } });

        const cut = fixture.test({ id: 'chat/news' });

        await vi.waitFor(() => {
            expect(server.responses).toHaveLength(2);
        });
        server.responses[1]?.socket?.destroy();

        await expect(cut).resolves.toMatchObject({
            ended: 'closed',
            closure: { code: 1006 },
            passed: false,
            failure: 'closed',
        });
    });

    it('waits for the events of one name and judges each against its message', async () => {
        await fixture.saved('price', 'socketio', {
            event: 'price',
            payload: '{}',
            payloadType: 'json',
            schema: '{"properties":{"amount":{"type":"number"}}}',
            direction: 'incoming',
        });
        const report = await fixture.test({
            id: 'chat/news',
            waitFor: { event: 'price', messages: 2 },
        });

        expect(report).toMatchObject({ opened: true, ended: 'condition' });
        expect(report.frames.map(({ event, contract }) => [event, contract?.result])).toEqual([
            ['price', 'matches'],
            [undefined, undefined],
            ['price', 'differs'],
        ]);
    });

    it('waits for a number of events and reads one with no name against a message', async () => {
        await fixture.saved('notice', 'message', {
            payload: '{}',
            payloadType: 'json',
            schema: '{"required":["kind"]}',
            direction: 'incoming',
        });
        const report = await fixture.test({ id: 'chat/news', waitFor: { messages: 3 } });

        expect(report.ended).toBe('condition');
        expect(report.frames[1]?.contract).toMatchObject({ message: 'notice', result: 'matches' });
    });

    it('refuses to send, saying what to do instead, and dials nothing', async () => {
        const id = await fixture.saved('hello', 'message', {
            payload: 'hola',
            payloadType: 'text',
            schema: '',
        });
        const said = await fixture.session.refusal('test_connection', {
            id: 'chat/news',
            send: [id],
        });

        expect(said).toContain('only receives');
        expect(said).toContain('waitFor');
        expect(server.requests).toHaveLength(0);
    });
});

describe('a stream of server-sent events an agent registers', () => {
    it('is written with its own limit and certificate check', async () => {
        const written = await fixture.session.json(
            'create_connection',
            {
                workspace: 'Chat',
                name: 'Prices',
                transport: 'sse',
                url: 'https://chat.test/events',
                sse: { maximumMessageSizeKiB: 64, verifyCertificate: false },
            },
            z.object({ id: z.string() }),
        );
        const root = fixture.cli.realtimeRoot;

        expect(await readConnection(root, 'chat', written.id.replace('chat/', ''))).toMatchObject({
            transport: 'sse',
            sse: { maximumMessageSizeKiB: 64, verifyCertificate: false },
        });
    });
});
