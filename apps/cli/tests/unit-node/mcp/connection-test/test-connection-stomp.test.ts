// The tool of `test-connection-tool.ts` over STOMP: it subscribes, sends with or without a
// receipt, waits by destination, judges contracts and says what the broker refused.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    confirming,
    headerIn,
    messageFrame,
    refusing,
} from '../../../../../../packages/transport-async/tests/support/stomp-bench.js';
import {
    startStompServer,
    type StompScript,
    type StompTestServer,
} from '../../../../../../packages/transport-async/tests/support/stomp-server.js';
import {
    type ConnectionFixture,
    startConnectionFixture,
} from '../../support/connection-fixture.js';

/** Confirms what asks for it and gives back under `/topic/a.b` whatever is sent. */
function echoing(): StompScript {
    const confirm = confirming();
    let subscription: string | undefined;

    return (frame, peer) => {
        confirm(frame, peer);

        if (frame.startsWith('SUBSCRIBE\n')) {
            subscription = headerIn(frame, 'id');
        }

        if (frame.startsWith('SEND\n') && subscription !== undefined) {
            const headers = ['destination:/topic/a.b', 'message-id:1'];
            const body = frame.slice(frame.indexOf('\n\n') + 2);

            peer.write(messageFrame([...headers, `subscription:${subscription}`], body));
        }
    };
}

const READING = '{"type":"object","properties":{"celsius":{"type":"number"}}}';

const SEND = { destination: '/topic/a.b', payload: 'on', payloadType: 'text', schema: '' };

let fixture: ConnectionFixture;
let server: StompTestServer | undefined;

beforeEach(async () => {
    fixture = await startConnectionFixture();
});

afterEach(async () => {
    await fixture.stop();
    await server?.close();
});

/** A connection to a broker that runs `script`, asking for these destinations. */
async function connected(script: StompScript, ...asked: string[]): Promise<StompTestServer> {
    server = await startStompServer('tcp', script);
    await fixture.connection('home', {
        transport: 'stomp',
        url: server.url,
        subscriptions: asked.map((destination) => ({ destination, enabled: true })),
    });

    return server;
}

describe('a test of a STOMP connection', () => {
    it('subscribes, sends, waits as it was subscribed and judges the contract', async () => {
        await connected(echoing(), '/topic/a.*');
        await fixture.saved('reading', 'stomp', {
            destination: '/topic/a.b',
            payload: '{}',
            payloadType: 'json',
            schema: READING,
            direction: 'incoming',
        });
        const id = await fixture.saved('send', 'stomp', {
            destination: '/topic/a.b',
            payload: '{"celsius":"hot"}',
            payloadType: 'json',
            schema: '',
        });
        const report = await fixture.test({
            id: 'chat/home',
            send: [id],
            waitFor: { event: '/topic/a.*' },
        });

        expect(report).toMatchObject({ opened: true, ended: 'condition', passed: true });
        expect(report.frames).toContainEqual(
            expect.objectContaining({
                direction: 'in',
                event: '/topic/a.b',
                subscribedTo: '/topic/a.*',
                contract: expect.objectContaining({ result: 'differs' }) as unknown,
            }),
        );
    });

    it('is done at the receipt of what it sent', async () => {
        const broker = await connected(confirming());
        const id = await fixture.saved('send', 'stomp', SEND);
        const report = await fixture.test({ id: 'chat/home', send: [id] });
        const sent = broker.frames.find((frame) => frame.startsWith('SEND\n'));

        expect(report).toMatchObject({ ended: 'settled', passed: true });
        expect(report.frames.some((frame) => frame.replyTo !== undefined)).toBe(true);
        expect(headerIn(sent, 'content-type')).toBe('text/plain');
        expect(headerIn(sent, 'receipt')).toBeDefined();
    });

    it('does not wait for an answer a send without receipt never has', async () => {
        await connected(confirming());
        const id = await fixture.saved('send', 'stomp', { ...SEND, receipt: false });
        const report = await fixture.test({ id: 'chat/home', send: [id] });

        expect(report).toMatchObject({ ended: 'settled', passed: true });
        expect(report.frames.map(({ direction }) => direction)).toEqual(['out']);
    });

    it('fails a test whose subscription the broker refused', async () => {
        await connected(refusing('SUBSCRIBE', 'not yours'), '/queue/closed');

        const report = await fixture.test({ id: 'chat/home' });

        expect(report).toMatchObject({ opened: true, passed: false, failure: 'subscribe' });
        expect(report.frames).toContainEqual(
            expect.objectContaining({ subscription: 'refused', event: '/queue/closed' }),
        );
    });

    it('takes the ERROR of a broker for a refusal, never for the message it waits for', async () => {
        await connected(refusing('SEND', 'Unknown destination'));

        const id = await fixture.saved('send', 'stomp', { ...SEND, receipt: false });
        const report = await fixture.test({
            id: 'chat/home',
            send: [id],
            waitFor: { messages: 1 },
        });

        expect(report).toMatchObject({ ended: 'closed', passed: false, failure: 'publish' });
        expect(report.frames).toContainEqual(
            expect.objectContaining({ event: 'ERROR', refused: true }),
        );
    });
});
