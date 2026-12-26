// The `passed` of a test of a connection, as `connection-test.ts` answers it.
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
    await fixture.connection('echo', { url: echo.url });
});

afterEach(async () => {
    await fixture.stop();
    await echo.close();
});

describe('the verdict of a test of a connection', () => {
    it('passes when it opened, everything left and what it waited for came', async () => {
        const hello = await fixture.saved('hello', 'message', {
            payload: 'hello',
            payloadType: 'text',
        });
        const report = await fixture.test({
            id: 'chat/echo',
            send: [hello],
            waitFor: { messages: 1 },
        });

        expect(report).toMatchObject({ passed: true, ended: 'condition' });
    });

    it('does not pass when what it waited for never came', async () => {
        const report = await fixture.test({
            id: 'chat/echo',
            waitFor: { messages: 1 },
            timeoutMs: 300,
        });

        expect(report).toMatchObject({ passed: false, opened: true, ended: 'timeout' });
    });

    it('does not pass when the connection never opened', async () => {
        await fixture.connection('nobody', { url: 'ws://127.0.0.1:1' });
        const report = await fixture.test({ id: 'chat/nobody' });

        expect(report).toMatchObject({ passed: false, opened: false });
    });
});
