// A saved message that says the server sends it, sent by `test_connection`
// (`test-connection-tool.ts`): the app sends it as any other, so the tool does too.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startEchoServer } from '../../../../../../packages/transport-async/tests/support/echo-server.js';
import {
    type ConnectionFixture,
    startConnectionFixture,
} from '../../support/connection-fixture.js';

let fixture: ConnectionFixture;
let echo: Awaited<ReturnType<typeof startEchoServer>>;

beforeEach(async () => {
    fixture = await startConnectionFixture();
    echo = await startEchoServer();
});

afterEach(async () => {
    await fixture.stop();
    await echo.close();
});

describe('a message the server sends, in a test of a connection', () => {
    it('is sent when "send" names it, as the app lets a person send it', async () => {
        await fixture.connection('echo', { url: echo.url });
        const welcome = await fixture.saved('welcome', 'message', {
            payload: 'welcome',
            payloadType: 'text',
            direction: 'incoming',
        });
        const report = await fixture.test({
            id: 'chat/echo',
            send: [welcome],
            waitFor: { messages: 1 },
        });

        expect(report).toMatchObject({ passed: true, sent: [{ id: welcome }] });
        expect(echo.received()).toEqual(['welcome']);
    });

    it('is named by its address too, and answers its id', async () => {
        await fixture.connection('echo', { url: echo.url });
        const hello = await fixture.saved('hello', 'message', {
            payload: 'hello',
            payloadType: 'text',
        });
        const report = await fixture.test({
            id: 'chat/echo',
            send: ['Chat/saved/hello'],
            waitFor: { messages: 1 },
        });

        expect(report).toMatchObject({ passed: true, sent: [{ id: hello }] });
    });

    /** An agent reads the description before it picks what to send: a test acts as the client. */
    it('is told of in the description of the tool', async () => {
        const { tools } = await fixture.session.client.listTools();
        const tool = tools.find(({ name }) => name === 'test_connection');

        expect(tool?.description).toContain('`direction: "incoming"`');
    });
});
