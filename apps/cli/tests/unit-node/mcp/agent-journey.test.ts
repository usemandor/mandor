import { execFileSync } from 'node:child_process';

import { parseRequestItem } from '@mandor/schema';
import {
    listDocs,
    listEnvironments,
    loadRepo,
    readDoc,
    readFolderSettings,
    readItem,
} from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const MADE = z.object({ id: z.string() });
const HASHED = z.object({ id: z.string(), hash: z.string() });

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function made(tool: string, args: Record<string, unknown>): Promise<z.infer<typeof MADE>> {
    return session.json(tool, args, MADE);
}

function hashed(tool: string, args: Record<string, unknown>): Promise<z.infer<typeof HASHED>> {
    return session.json(tool, args, HASHED);
}

const DESCRIPTION = 'The orders of the shop. Send the key of the shop in every call.';

/** A workspace with its environment, one collection with a folder, and a request inside. */
async function designed(): Promise<{ workspace: string; group: string; request: string }> {
    const workspace = await hashed('create_workspace', {
        origin: 'Local',
        app: 'request',
        name: 'Shop API',
    });
    const environment = await made('create_environment', {
        workspace: workspace.id,
        name: 'Local',
        variables: [
            { name: 'baseUrl', value: 'http://localhost:3000' },
            { name: 'apiKey', secret: true },
        ],
    });

    await session.json(
        'update_workspace',
        {
            workspace: workspace.id,
            expectedHash: workspace.hash,
            defaultEnvironment: environment.id,
        },
        HASHED,
    );

    const collection = await made('create_collection', { workspace: workspace.id, name: 'Orders' });
    const { hash } = await session.json(
        'get_folder',
        { id: collection.id },
        z.object({ hash: z.string() }),
    );

    await hashed('update_folder', {
        id: collection.id,
        expectedHash: hash,
        description: DESCRIPTION,
        auth: { type: 'bearer', token: '{{apiKey}}' },
        headers: [{ key: 'Accept', value: 'application/json' }],
    });

    const folder = await made('create_folder', { parent: collection.id, name: 'By id' });
    const request = await hashed('create_request', {
        parent: folder.id,
        name: 'Get order',
        url: '{{baseUrl}}/orders/:id',
        pathParams: [{ key: 'id', value: '7', description: 'The order.' }],
        query: [{ key: 'expand', value: 'lines', enabled: false }],
        bodySchema: '{"type":"object","properties":{"id":{"type":"integer"}}}',
        scripts: {
            onResponse: { source: "pm.test('found', () => pm.response.to.have.status(200));" },
        },
    });
    const found = await hashed('save_example', {
        id: request.id,
        expectedHash: request.hash,
        name: 'Found',
        body: '{"id":7}',
    });

    await hashed('save_example', {
        id: request.id,
        expectedHash: found.hash,
        name: 'Missing',
        status: '404',
        body: '{"error":"not found"}',
    });
    await session.json(
        'create_doc',
        { workspace: workspace.id, title: 'Getting started', text: 'Set `apiKey` first.\n' },
        z.object({ name: z.string() }),
    );

    return { workspace: workspace.id, group: collection.id, request: request.id };
}

function git(...args: string[]): string {
    return execFileSync('git', args, { cwd: fixture.root, encoding: 'utf8' });
}

/** The path under its workspace of an id the tools answered. */
function pathOf(id: string): string {
    return id.slice(id.indexOf('/') + 1);
}

describe('an agent that designs an API over MCP', () => {
    it('leaves on disk everything the app shows, committed and without the secret', async () => {
        const { workspace, group, request } = await designed();
        const root = fixture.root;
        const { workspaces } = await loadRepo(root);
        const { environments } = await listEnvironments(root, workspace);
        const [environment] = environments;

        expect(workspaces.find(({ id }) => id === workspace)).toMatchObject({
            name: 'Shop API',
            kind: 'sync',
            defaultEnvironment: environment?.id,
        });
        expect(environment?.variables).toEqual([
            { name: 'baseUrl', value: 'http://localhost:3000', enabled: true, secret: false },
            { name: 'apiKey', value: '', enabled: true, secret: true },
        ]);
        expect(await readFolderSettings(root, workspace, pathOf(group))).toMatchObject({
            name: 'Orders',
            description: DESCRIPTION,
            auth: { type: 'bearer', token: '{{apiKey}}' },
            headers: [{ key: 'Accept', value: 'application/json' }],
        });

        const item = parseRequestItem(await readItem(root, workspace, pathOf(request)));

        expect(item).toMatchObject({
            name: 'Get order',
            url: '{{baseUrl}}/orders/:id',
            pathParams: [{ key: 'id', value: '7', description: 'The order.' }],
            scripts: { onResponse: { source: expect.stringContaining('pm.test') as unknown } },
            examples: [
                { name: 'Found', status: '200', body: '{\n  "id": 7\n}' },
                { name: 'Missing', status: '404' },
            ],
        });
        expect(item.bodySchema).toContain('integer');

        const [doc] = await listDocs(root, workspace);

        expect(doc?.title).toBe('Getting started');
        expect(await readDoc(root, workspace, doc?.name ?? '')).toContain('Set `apiKey` first.');
        expect(git('status', '--porcelain')).toBe('');
        expect(git('log', '--format=%s')).toContain('create doc Getting started');
    });
});
