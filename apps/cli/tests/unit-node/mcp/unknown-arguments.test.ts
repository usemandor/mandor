import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type CliFixture, seedOrders, startCliFixture } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    session = await startMcpSession(fixture.appData, {
        allow: { execute: true, scripts: true, secretsEnv: true },
    });
    await seedOrders(fixture);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

describe('an argument a tool does not know', () => {
    it('is refused by every tool of the server, naming it', async () => {
        const { tools } = await session.client.listTools();
        const answers = await Promise.all(
            tools.map(async ({ name }) => {
                const { isError, text } = await session.call(name, { zzUnknown: true });

                return { name, refused: isError && text.includes('Unknown field "zzUnknown"') };
            }),
        );

        expect(tools.map(({ name }) => name)).toEqual(
            expect.arrayContaining(['send_request', 'run_collection', 'test_connection']),
        );
        expect(answers.filter(({ refused }) => !refused).map(({ name }) => name)).toEqual([]);
    });

    it.each([
        ['send_request', 'env', 'environment'],
        ['run_collection', 'env', 'environment'],
        ['test_connection', 'timeout', 'timeoutMs'],
        ['get_item', 'ID', 'id'],
        ['create_request', 'metodo', 'method'],
    ])('tells %s that "%s" is likely "%s"', async (tool, sent, meant) => {
        const reason = await session.refusal(tool, { [sent]: 'x' });

        expect(reason).toContain(`Unknown field "${sent}". Did you mean "${meant}"?`);
    });

    it('lists what a tool takes when nothing is close', async () => {
        const reason = await session.refusal('delete_folder', { force: true });

        expect(reason).toContain('Unknown field "force". It takes: id.');
    });
});

describe('a server whose program was installed again', () => {
    it('says so beside the field it does not know, and only then', async () => {
        let installed = false;
        const old = await startMcpSession(fixture.appData, { updated: () => installed });
        const before = await old.refusal('list_workspaces', { zzUnknown: true });

        installed = true;

        const after = await old.refusal('list_workspaces', { zzUnknown: true });

        await old.close();

        expect(before).not.toContain('Mandor was updated');
        expect(after).toContain(
            'Mandor was updated since this server started: restart the session.',
        );
    });
});
