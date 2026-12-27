import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    session = await startMcpSession(fixture.appData, {
        allow: { execute: true, scripts: true, secretsEnv: true },
    });
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

const WITH_ID = z.object({
    properties: z.object({ id: z.object({ description: z.string().optional() }) }),
});

/** What each tool that takes an `id` says of it. */
async function idsSaid(): Promise<Map<string, string>> {
    const { tools } = await session.client.listTools();

    return new Map(
        tools.flatMap(({ name, inputSchema }) => {
            const read = WITH_ID.safeParse(inputSchema);

            return read.success ? [[name, read.data.properties.id.description ?? '']] : [];
        }),
    );
}

describe('the id a tool takes', () => {
    it('is described by every tool that has one', async () => {
        const said = await idsSaid();

        expect([...said].filter(([, text]) => text === '').map(([name]) => name)).toEqual([]);
    });

    it('is a request for send_request, and a folder too only where one is taken', async () => {
        const said = await idsSaid();

        expect(said.get('send_request')).toContain('request');
        expect(said.get('send_request')).not.toContain('folder');
        expect(said.get('run_collection')).toContain('collection, folder or request');
        expect(said.get('get_item')).toContain('not a folder');
    });
});
