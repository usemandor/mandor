import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { SEND_DESCRIPTION, SEND_INPUT } from '../../../src/mcp/send-input.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    await fixture.request('orders/feed', { name: 'Feed', url: '{{baseUrl}}/events/open' });
    session = await startMcpSession(fixture.appData, { allow: { execute: true } });
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

const SENT = z.object({
    passed: z.boolean(),
    failure: z.string().nullable().optional(),
    error: z.object({ code: z.string() }).nullable(),
    stream: z.object({ events: z.number(), stopped: z.string() }).optional(),
    response: z
        .object({ incomplete: z.boolean().optional(), body: z.object({ text: z.string() }) })
        .nullable(),
});

describe('send_request on an answer of events', () => {
    it('stops a stream that never ends at the events asked and answers what came', async () => {
        const id = 'payments/orders/feed';
        const sent = await session.json('send_request', { id, maxEvents: 2 }, SENT);

        expect(sent).toMatchObject({
            passed: true,
            error: null,
            stream: { events: 2, stopped: 'maxEvents' },
            response: { incomplete: true },
        });
        expect(sent.response?.body.text).toContain('data: one');
    });

    it('keeps a failed test of a stream it stopped at the limit', async () => {
        const source = "mandor.test('token is set', () => mandor.expect(1).to.equal(2));";

        await fixture.request('orders/checked', {
            name: 'Checked',
            url: '{{baseUrl}}/events/open',
            scripts: { onBeforeRequest: { source } },
        });

        await session.close();
        session = await startMcpSession(fixture.appData, {
            allow: { execute: true, scripts: true },
        });

        const id = 'payments/orders/checked';
        const sent = await session.json('send_request', { id, maxEvents: 2 }, SENT);

        expect(sent).toMatchObject({
            passed: false,
            failure: 'tests',
            error: null,
            stream: { stopped: 'maxEvents' },
        });
    });

    it('stops at the time asked, for a curl that saves nothing', async () => {
        const curl = `${fixture.origin}/events/open`;
        const sent = await session.json('send_request', { curl, maxSeconds: 0.2 }, SENT);

        expect(sent.stream).toEqual({ events: 2, stopped: 'maxSeconds' });
        expect(sent.error).toBeNull();
    });

    it('says the server closed a stream that ended by itself', async () => {
        const curl = `${fixture.origin}/events`;
        const sent = await session.json('send_request', { curl }, SENT);

        expect(sent.stream).toEqual({ events: 2, stopped: 'closed' });
    });

    it('says nothing of a stream of an answer that is none', async () => {
        const sent = await session.json('send_request', { curl: `${fixture.origin}/x` }, SENT);

        expect(sent.stream).toBeUndefined();
    });

    it('takes a whole number of events and tells of both limits in a short description', () => {
        expect(SEND_INPUT.safeParse({ id: 'a', maxEvents: 1.5 }).success).toBe(false);
        expect(SEND_INPUT.safeParse({ id: 'a', maxSeconds: 0 }).success).toBe(false);
        expect(SEND_DESCRIPTION).toContain('"maxEvents"');
        expect(SEND_DESCRIPTION.length).toBeLessThanOrEqual(2048);
    });
});
