// What `run_collection` tells a client that asked to hear how far the run is.
import type { Progress } from '@modelcontextprotocol/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type CliFixture, seedOrders, startCliFixture } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const RUN = { name: 'run_collection', arguments: { id: 'payments/orders' } };

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
    session = await startMcpSession(fixture.appData, { allow: { execute: true } });
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

describe('the progress of a run', () => {
    it('is told once a request, as each ends, to a client that asked for it', async () => {
        const heard: Progress[] = [];

        await session.client.callTool(RUN, { onprogress: (progress) => heard.push(progress) });

        expect(heard).toEqual([
            { progress: 1, total: 2, message: 'Create: passed' },
            { progress: 2, total: 2, message: 'List: passed' },
        ]);
    });

    it('is told to nobody who did not ask', async () => {
        const errors: Error[] = [];

        session.client.onerror = (error) => errors.push(error);
        const answer = await session.client.callTool(RUN);

        expect(answer.isError).not.toBe(true);
        expect(errors).toEqual([]);
    });
});
