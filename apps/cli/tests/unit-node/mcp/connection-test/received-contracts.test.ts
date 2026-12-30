// What arrives in a test of a connection against the schema of the message that owns it
// (`received-contracts.ts`), and what `strict` makes of a difference.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startEchoServer } from '../../../../../../packages/transport-async/tests/support/echo-server.js';
import { startGraphqlServer } from '../../../../../../packages/transport-async/tests/support/graphql-server.js';
import { startSocketIoServer } from '../../../../../../packages/transport-async/tests/support/socketio-server.js';
import { waitFor } from '../../../../../../packages/transport-async/tests/support/wait-for.js';
import {
    type ConnectionFixture,
    startConnectionFixture,
} from '../../support/connection-fixture.js';

const PAID = '{"event":"orders.paid","total":"ten"}';
const NUMBER = '{"properties":{"total":{"type":"number"}}}';
const TEXT = '{"properties":{"total":{"type":"string"}}}';
const FLAG = '{"properties":{"total":{"type":"boolean"}}}';
/** A frame that names no channel. */
const UNNAMED = '{"total":"ten"}';

let fixture: ConnectionFixture;
let echo: Awaited<ReturnType<typeof startEchoServer>>;

beforeEach(async () => {
    fixture = await startConnectionFixture();
    echo = await startEchoServer();
    await fixture.connection('echo', { url: echo.url });
});

afterEach(async () => {
    await fixture.stop();
    await echo.close();
});

function paid(path: string, extra: object): Promise<string> {
    return fixture.saved(path, 'message', { payload: PAID, payloadType: 'json', ...extra });
}

function plain(path: string, extra: object = {}): Promise<string> {
    return fixture.saved(path, 'message', { payload: UNNAMED, payloadType: 'json', ...extra });
}

async function sending(id: string, strict?: boolean) {
    return fixture.test({ id: 'chat/echo', send: [id], waitFor: { messages: 1 }, strict });
}

function received(report: Awaited<ReturnType<typeof sending>>) {
    return report.frames.find(({ direction }) => direction === 'in')?.contract;
}

describe('what arrives in a test of a connection', () => {
    it('is told against the schema of the message of its channel', async () => {
        const id = await paid('paid', { channel: 'orders.paid', schema: NUMBER });
        const report = await sending(id);

        expect(report).toMatchObject({ passed: true, failure: null });
        expect(received(report)).toEqual({ message: 'paid', result: 'differs' });
    });

    it.each([
        ['one that arrived differs', { channel: 'orders.paid', schema: NUMBER }],
        ['one that left differs', { schema: NUMBER }],
    ])('fails a strict test when %s', async (_case, message) => {
        const id = await paid('paid', message);

        await expect(sending(id, true)).resolves.toMatchObject({
            passed: false,
            failure: 'contract',
        });
    });

    it('asks the message the server sends before the one of the client', async () => {
        const id = await paid('ask', { channel: 'orders.paid', schema: NUMBER });

        await paid('answer', { channel: 'orders.paid', schema: TEXT, direction: 'incoming' });

        const report = await sending(id);

        expect(received(report)).toEqual({ message: 'answer', result: 'matches' });
    });

    it('names the one a frame with no channel meets among those the server sends', async () => {
        const id = await plain('ask');

        await plain('count', { schema: NUMBER, direction: 'incoming' });
        await plain('words', { schema: TEXT, direction: 'incoming' });

        const report = await sending(id, true);

        expect(report.passed).toBe(true);
        expect(received(report)).toEqual({ message: 'words', result: 'matches' });
    });

    it('says a frame with no channel met none of them, and strict fails on it', async () => {
        const id = await plain('ask');

        await plain('count', { schema: NUMBER, direction: 'incoming' });
        await plain('flag', { schema: FLAG, direction: 'incoming' });

        const report = await sending(id, true);

        expect(report).toMatchObject({ passed: false, failure: 'contract' });
        expect(received(report)).toEqual({ result: 'unmatched', tried: 2 });
        await expect(sending(id)).resolves.toMatchObject({ passed: true, failure: null });
    });

    it('compares nothing when the server documents no message without a channel', async () => {
        const id = await plain('ask', { schema: TEXT });

        await plain('paid', { channel: 'orders.paid', schema: NUMBER, direction: 'incoming' });

        const report = await sending(id, true);

        expect(report.passed).toBe(true);
        expect(received(report)).toBeUndefined();
    });

    it.each([
        ['plain text', { payload: 'pong', payloadType: 'text' }],
        ['text that only opens like an object', { payload: '{ nope', payloadType: 'text' }],
        ['a binary frame', { payload: '{"total":1}', payloadType: 'binary' }],
    ])('compares nothing of %s', async (_case, sent) => {
        const id = await fixture.saved('ask', 'message', sent);

        await plain('count', { schema: NUMBER, direction: 'incoming' });

        const report = await sending(id, true);

        expect(report.passed).toBe(true);
        expect(received(report)).toBeUndefined();
    });

    it('reads no message of a WebSocket against a frame of a GraphQL socket', async () => {
        const server = await startGraphqlServer();

        await fixture.connection('gql', { transport: 'graphql', url: server.url });
        await plain('count', { schema: NUMBER, direction: 'incoming' });

        const hello = await fixture.saved('hello', 'operation', {
            graphql: { query: '{ hello }', variables: '' },
        });
        const report = await fixture.test({ id: 'chat/gql', send: [hello], strict: true });

        await server.close();

        expect(report.passed).toBe(true);
        expect(report.frames.some(({ direction }) => direction === 'in')).toBe(true);
        expect(report.frames.filter((frame) => frame.contract !== undefined)).toEqual([]);
    });

    it('judges a frame whole, however large it is', async () => {
        const pad = 'a'.repeat(100 * 1024);
        const id = await paid('paid', {
            payload: `{"event":"orders.paid","total":"ten","pad":"${pad}"}`,
            channel: 'orders.paid',
            schema: NUMBER,
            direction: 'incoming',
        });
        const report = await sending(id, true);

        expect(report).toMatchObject({ passed: false, failure: 'contract' });
        expect(received(report)).toEqual({ message: 'paid', result: 'differs' });
    });

    it.each([
        ['what arrived', { channel: 'orders.paid', direction: 'incoming' }],
        ['what left', { channel: 'orders.sent' }],
    ])('fails a strict test when the schema cannot check %s', async (_case, message) => {
        const id = await paid('paid', { ...message, schema: '{"$ref":"Ghost"}' });

        await expect(sending(id, true)).resolves.toMatchObject({
            passed: false,
            failure: 'contract-unchecked',
        });
        await expect(sending(id)).resolves.toMatchObject({ passed: true, failure: null });
    });

    it.each([
        ['a list', [1, 2], '{"type":"object"}', 'differs'],
        ['a number', 5, '{"type":"string"}', 'differs'],
        ['a text', 'hola', '{"type":"number"}', 'differs'],
        ['a text of digits', '5', '{"type":"string"}', 'matches'],
    ])('judges %s a documented Socket.IO event carries', async (_case, payload, schema, result) => {
        const server = await startSocketIoServer();

        await fixture.connection('io', { transport: 'socketio', url: server.url });
        await fixture.saved('news', 'socketio', {
            event: 'news',
            payload: '1',
            payloadType: 'json',
            schema,
            direction: 'incoming',
        });

        const run = fixture.test({ id: 'chat/io', waitFor: { event: 'news' }, strict: true });

        await waitFor(() => {
            expect(server.clientCount()).toBe(1);
        });
        server.broadcast('news', payload);

        const report = await run;

        await server.close();
        expect(received(report)).toEqual({ message: 'news', result });
        expect(report.failure).toBe(result === 'differs' ? 'contract' : null);
    });

    it('says nothing of a frame whose message has no schema', async () => {
        const id = await paid('paid', { channel: 'orders.paid' });
        const report = await sending(id, true);

        expect(report.passed).toBe(true);
        expect(received(report)).toBeUndefined();
    });
});
