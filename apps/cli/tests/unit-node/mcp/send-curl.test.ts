import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { McpAllow } from '../../../src/mcp/mcp-options.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';
import { SECRET } from '../support/runs.js';

let fixture: CliFixture;
let session: McpSession | undefined;

beforeEach(async () => {
    fixture = await startCliFixture();
});

afterEach(async () => {
    await session?.close();
    session = undefined;
    await fixture.stop();
});

async function served(allow: Partial<McpAllow> = {}): Promise<McpSession> {
    session = await startMcpSession(fixture.appData, {
        allow: { execute: true, ...allow },
        env: { MANDOR_VAR_TOKEN: SECRET },
    });

    return session;
}

const SENT = z.object({
    id: z.string().optional(),
    name: z.string().optional(),
    status: z.number().nullable(),
    passed: z.boolean(),
    warnings: z.array(z.string()),
    request: z.object({
        method: z.string(),
        url: z.string(),
        headers: z.array(z.tuple([z.string(), z.string()])),
    }),
    response: z.object({ status: z.number(), body: z.object({ text: z.string() }) }),
});

/** The header the server took with this name, of the last request. */
function took(name: string): unknown {
    return fixture.received.at(-1)?.headers[name];
}

describe('sending a curl with send_request', () => {
    it('sends a url alone and saves nothing', async () => {
        const agent = await served();
        const sent = await agent.json('send_request', { curl: `${fixture.origin}/health` }, SENT);

        expect(sent).toMatchObject({ status: 200, warnings: [], request: { method: 'GET' } });
        expect(sent.id).toBeUndefined();
        expect(fixture.received.map(({ url }) => url)).toEqual(['/health']);
    });

    it('sends a curl command and names what of it is not followed', async () => {
        const agent = await served();
        const curl = `curl -X POST ${fixture.origin}/orders -d '{"sku":"tea"}' --bogus`;
        const sent = await agent.json('send_request', { curl }, SENT);

        expect(sent.request.method).toBe('POST');
        expect(sent.warnings).toEqual([expect.stringContaining('--bogus')]);
        expect(fixture.received.at(-1)?.body).toBe('{"sku":"tea"}');
    });

    it('takes the variables of the workspace named, and those of the call above them', async () => {
        const agent = await served();
        const curl = '{{baseUrl}}/orders/{{order}}';
        const variables = { order: '7' };

        await agent.json('send_request', { curl, workspace: 'Payments', variables }, SENT);

        expect(fixture.received.at(-1)?.url).toBe('/orders/7');
    });

    it('says how to name a workspace when the host has no value', async () => {
        const agent = await served();
        const stopped = z.object({ error: z.object({ message: z.string() }) });
        const { error } = await agent.json('send_request', { curl: '{{baseUrl}}/x' }, stopped);

        expect(error.message).toContain('pass "workspace", or pass it in "variables"');
        expect(fixture.received).toEqual([]);
    });

    it('never reads a file a command names, and sends nothing', async () => {
        const file = join(fixture.root, 'private.txt');

        await writeFile(file, 'not for the wire');

        const agent = await served();

        const flags = [`-d @${file}`, `-F doc=@${file}`, `--data-binary @${file}`, `-o ${file}`];

        for (const flag of flags) {
            const curl = `curl ${fixture.origin}/x ${flag}`;

            expect(await agent.refusal('send_request', { curl })).toContain('Nothing was sent');
        }

        expect(fixture.received).toEqual([]);
    });

    it('gives the url it wrote no secret unless an environment names where it goes', async () => {
        const agent = await served({ secretsEnv: true });
        const elsewhere = fixture.origin.replace('127.0.0.1', 'localhost');
        const header = '-H "X-Token: {{token}}"';

        for (const [origin, expected] of [
            [fixture.origin, SECRET],
            [elsewhere, '{{token}}'],
        ]) {
            const curl = `curl ${String(origin)}/x ${header}`;

            await agent.json('send_request', { curl, workspace: 'Payments' }, SENT);

            expect(took('x-token')).toBe(expected);
        }
    });

    it.each([
        [{}, 'one of the two'],
        [{ curl: 'https://api.example.com', id: 'payments/orders/list' }, 'one of the two'],
        [{ id: 'payments/orders/list', workspace: 'Payments' }, 'goes with "curl"'],
        [{ curl: 'https://api.example.com', environment: 'Local' }, 'pass "workspace"'],
        [{ curl: 'https://api.example.com', saveExample: { name: 'First' } }, 'create_request'],
        [{ curl: 'https://api.example.com', workspace: 'Chat' }, 'Realtime'],
        [{ curl: 'curl -X' }, '-X'],
    ])('refuses %j, and sends nothing', async (args, reason) => {
        expect(await (await served()).refusal('send_request', args)).toContain(reason);
        expect(fixture.received).toEqual([]);
    });
});
