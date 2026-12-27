import { memoryTokenStore, type RequestAnswer } from '@mandor/runner';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { agentRun, type ExecuteContext } from '../../../src/mcp/agent-run.js';
import { findNode } from '../../../src/mcp/node-place.js';
import { type CliFixture, seedOrders, startCliFixture } from '../support/cli-fixture.js';
import { NOTHING } from '../support/mcp-session.js';
import { testIo } from '../support/test-io.js';

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
});

afterEach(async () => {
    await fixture.stop();
});

function context(): ExecuteContext {
    return {
        io: testIo(['mcp'], { appData: fixture.appData }).io,
        repos: [],
        origin: null,
        app: null,
        allow: { ...NOTHING, execute: true },
        ended: new AbortController().signal,
        tokens: memoryTokenStore(),
    };
}

describe('a run an agent asks for', () => {
    /** A tool keeps what it answers as each request ends, and lets the rest go. */
    it('hands each answer over as its request ends, in the order of the run', async () => {
        const served = context();
        const kept: RequestAnswer[] = [];
        const place = await findNode(served, 'payments/orders');
        const run = await agentRun(
            served,
            { place, input: { id: 'payments/orders' } },
            (answer) => {
                kept.push(answer);
            },
            new AbortController().signal,
        );

        expect(kept.map(({ response }) => response?.status)).toEqual([200, 200]);
        expect(run.steps.map(({ id }) => id)).toEqual(['orders/create', 'orders/list']);
        expect(fixture.received.map(({ url }) => url)).toEqual([
            '/echo?step=create',
            '/echo?step=list',
        ]);
    });

    it('refuses what the run refuses, with its reason', async () => {
        const served = context();
        const place = await findNode(served, 'payments/orders');
        const run = agentRun(
            served,
            { place, input: { id: 'payments/orders', tags: ['nightly'] } },
            () => undefined,
            new AbortController().signal,
        );

        await expect(run).rejects.toThrow('matches the tags');
    });
});
