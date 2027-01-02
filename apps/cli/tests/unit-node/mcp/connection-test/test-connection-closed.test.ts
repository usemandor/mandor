// How a test of a connection ends when the server hangs up on it: the verdict of `verdict.ts`.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startClosingWsServer } from '../../../../../../packages/transport-async/tests/support/closing-ws-server.js';
import {
    type ConnectionFixture,
    startConnectionFixture,
} from '../../support/connection-fixture.js';

let fixture: ConnectionFixture;
let server: Awaited<ReturnType<typeof startClosingWsServer>>;
let bye: string;

/** A connection to a server that closes with `code` at the first thing it reads. */
async function closingWith(code: number, scripts = {}): Promise<void> {
    server = await startClosingWsServer({ closeAfter: 1, code });
    await fixture.connection('closing', { url: server.url, scripts });
    bye = await fixture.saved('bye', 'message', { payload: 'bye', payloadType: 'text' });
}

beforeEach(async () => {
    fixture = await startConnectionFixture({ scripts: true });
});

afterEach(async () => {
    await fixture.stop();
    await server.close();
});

// The server holds its end open, which is the one socket left.
describe('a test whose server hangs up', () => {
    it('says with what code, and does not pass when it is the one of an error', async () => {
        await closingWith(1012);

        const report = await fixture.test({ id: 'chat/closing', send: [bye] }, 1);

        expect(report).toMatchObject({
            opened: true,
            ended: 'closed',
            closure: { code: 1012 },
            passed: false,
            failure: 'closed',
        });
    });

    /** How many servers refuse bad credentials: everybody is let in, and then turned away. */
    it('does not pass when it lets the connection in and turns it away at once', async () => {
        server = await startClosingWsServer({ closeAfter: 0, code: 1008, hangsUp: true });
        await fixture.connection('closing', { url: server.url });

        const report = await fixture.test({ id: 'chat/closing' }, 0);

        expect(report).toMatchObject({
            opened: true,
            ended: 'closed',
            closure: { code: 1008 },
            passed: false,
            failure: 'closed',
        });
    });

    it('passes with one that closes because it is done', async () => {
        await closingWith(1000);

        const report = await fixture.test({ id: 'chat/closing', send: [bye] }, 1);

        expect(report).toMatchObject({ ended: 'closed', passed: true, failure: null });
    });

    it('leaves it to the tests of the scripts when one ran', async () => {
        await closingWith(1011, {
            onConnect: { source: 'mandor.test("opened", () => {});' },
        });

        const report = await fixture.test({ id: 'chat/closing', send: [bye] }, 1);

        expect(report).toMatchObject({ ended: 'closed', passed: true, verified: true });
    });
});
