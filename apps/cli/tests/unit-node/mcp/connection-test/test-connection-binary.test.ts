// A binary message of the workspace over a socket, as `socket-sends.ts` sends it.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startEchoServer } from '../../../../../../packages/transport-async/tests/support/echo-server.js';
import {
    type ConnectionFixture,
    startConnectionFixture,
} from '../../support/connection-fixture.js';

let fixture: ConnectionFixture;

beforeEach(async () => {
    fixture = await startConnectionFixture();
});

afterEach(async () => {
    await fixture.stop();
});

describe('a test of a connection that sends bytes', () => {
    it('sends a binary message as the bytes it is written as', async () => {
        const echo = await startEchoServer();

        try {
            await fixture.connection('echo', { url: echo.url });
            const bytes = await fixture.saved('bytes', 'message', {
                payload: '68 69',
                payloadType: 'binary',
                binaryEncoding: 'hex',
            });
            const report = await fixture.test({
                id: 'chat/echo',
                send: [bytes],
                waitFor: { messages: 1 },
            });
            const out = report.frames.find(({ direction }) => direction === 'out');

            expect(echo.received()).toEqual(['hi']);
            expect(out).toMatchObject({ binary: true, data: Buffer.from('hi').toString('base64') });
        } finally {
            await echo.close();
        }
    });
});
