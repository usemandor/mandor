// What arrives in a test of a connection against the schema of the message that owns it
// (`received-contracts.ts`), and what `strict` makes of a difference.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startEchoServer } from '../../../../../../packages/transport-async/tests/support/echo-server.js';
import {
    type ConnectionFixture,
    startConnectionFixture,
} from '../../support/connection-fixture.js';

const PAID = '{"event":"orders.paid","total":"ten"}';
const NUMBER = '{"properties":{"total":{"type":"number"}}}';
const TEXT = '{"properties":{"total":{"type":"string"}}}';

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

    it('says nothing of a frame whose message has no schema', async () => {
        const id = await paid('paid', { channel: 'orders.paid' });
        const report = await sending(id, true);

        expect(report.passed).toBe(true);
        expect(received(report)).toBeUndefined();
    });
});
