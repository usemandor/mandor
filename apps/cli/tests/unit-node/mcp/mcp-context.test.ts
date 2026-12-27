import { createWorkspace } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type McpContext, servedWorkspaces } from '../../../src/mcp/mcp-context.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { NOTHING } from '../support/mcp-session.js';
import { testIo } from '../support/test-io.js';

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
});

afterEach(async () => {
    await fixture.stop();
});

function context(fields: Partial<Omit<McpContext, 'io'>> = {}): McpContext {
    return {
        io: testIo(['mcp'], { appData: fixture.appData }).io,
        repos: [],
        origin: null,
        app: null,
        allow: NOTHING,
        ended: new AbortController().signal,
        ...fields,
    };
}

async function ids(served: McpContext): Promise<string[]> {
    return (await servedWorkspaces(served)).map(({ workspace }) => workspace.id).toSorted();
}

describe('the workspaces the server serves', () => {
    it('serves the workspaces of both apps in the origins of this machine', async () => {
        expect(await ids(context())).toEqual(['chat', 'payments']);
    });

    /** A server runs for hours: what the app made meanwhile is there at the next call. */
    it('reads them again on every call', async () => {
        const served = context();

        await ids(served);
        await createWorkspace(fixture.root, { id: 'billing', name: 'Billing', kind: 'sync' });

        expect(await ids(served)).toEqual(['billing', 'chat', 'payments']);
    });

    it('serves only a folder handed with --repo, and commits nothing there', async () => {
        const served = await servedWorkspaces(context({ repos: [fixture.realtimeRoot] }));

        expect(served.map(({ workspace, repo }) => [workspace.id, repo.commits])).toEqual([
            ['chat', false],
        ]);
    });
});
