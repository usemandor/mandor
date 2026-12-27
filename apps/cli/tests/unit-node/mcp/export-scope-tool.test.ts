// What `export_document` (`export-tool.ts`) takes out of a workspace: a collection, a folder or a
// folder or a request by its id (`export-target.ts`), and requests by their tags, as `mandor export` cuts them.
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { seedChat, seedExportable } from '../support/export-seed.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

let fixture: CliFixture;
let session: McpSession;
let path: string;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedExportable(fixture);
    session = await startMcpSession(fixture.appData);
    path = join(dirname(fixture.root), 'openapi.json');
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

/** The routes of the document a call writes. */
async function routes(input: Record<string, unknown>): Promise<string[]> {
    await session.json(
        'export_document',
        { format: 'openapi', path, overwrite: true, ...input },
        z.object({ written: z.array(z.string()) }),
    );

    const { paths } = z
        .object({ paths: z.record(z.string(), z.unknown()) })
        .parse(JSON.parse(await readFile(path, 'utf8')));

    return Object.keys(paths).toSorted();
}

/** The hosts of the servers of the AsyncAPI a call writes. */
async function hosts(input: Record<string, unknown>): Promise<string[]> {
    await session.json(
        'export_document',
        { format: 'asyncapi', path, overwrite: true, ...input },
        z.object({ written: z.array(z.string()) }),
    );

    const { servers = {} } = z
        .object({ servers: z.record(z.string(), z.object({ host: z.string() })).optional() })
        .parse(JSON.parse(await readFile(path, 'utf8')));

    return Object.values(servers).map(({ host }) => host);
}

function refused(input: Record<string, unknown>): Promise<string> {
    return session.refusal('export_document', { format: 'openapi', path, ...input });
}

describe('exporting a part of a workspace from an agent', () => {
    it('writes a collection, a folder or a request by its id', async () => {
        expect(await routes({ id: 'payments/orders' })).toEqual([
            '/internal/audit',
            '/orders',
            '/orders/list',
        ]);
        expect(await routes({ id: 'payments/orders/public' })).toEqual([
            '/internal/audit',
            '/orders/list',
        ]);
        expect(await routes({ id: 'payments/orders/create' })).toEqual(['/orders']);
    });

    it('carries no doc with an id unless "docs" names it', async () => {
        await session.json(
            'create_doc',
            { workspace: 'Payments', title: 'Getting started', text: 'Ask for a token.' },
            z.object({}),
        );

        await routes({ id: 'payments/orders' });
        expect(await readFile(path, 'utf8')).not.toContain('Ask for a token.');

        await routes({ id: 'payments/orders', docs: ['Getting started'] });
        expect(await readFile(path, 'utf8')).toContain('Ask for a token.');
    });

    it('carries with an id the servers of the connections "connections" names, or none', async () => {
        await seedChat(fixture);

        expect(await hosts({ id: 'chat/events' })).toEqual([]);
        expect(await hosts({ id: 'chat/events', connections: ['Live'] })).toEqual(['chat.test']);
        expect(await hosts({ id: 'chat/events', connections: ['live'] })).toEqual(['chat.test']);

        const { tools } = await session.client.listTools();
        const tool = tools.find(({ name }) => name === 'export_document');
        const { connections } = tool?.inputSchema.properties ?? {};

        expect(connections).toMatchObject({
            description: expect.stringContaining('none with "id"') as string,
        });
    });

    it('takes the tags that come out and those that stay, of the workspace or of an id', async () => {
        expect(await routes({ workspace: 'Payments', tags: ['partner'] })).toEqual([
            '/orders/list',
        ]);
        expect(await routes({ workspace: 'Payments', excludeTags: ['internal'] })).toEqual([
            '/orders',
            '/orders/list',
        ]);
        expect(await routes({ id: 'payments/orders/public', excludeTags: ['partner'] })).toEqual([
            '/internal/audit',
        ]);
    });

    it('says so when the tags leave nothing, and writes no file', async () => {
        expect(await refused({ workspace: 'Payments', tags: ['nobody'] })).toContain(
            'Nothing to export',
        );
        await expect(readFile(path, 'utf8')).rejects.toThrow();
    });

    it('takes a workspace or an id, one of the two', async () => {
        expect(await refused({})).toContain('"workspace" or "id"');
        expect(await refused({ workspace: 'Payments', id: 'payments/orders' })).toContain(
            '"workspace" or "id"',
        );
    });

    it('refuses an id that names nothing, telling where the ids are', async () => {
        expect(await refused({ id: 'payments/nothing' })).toContain('list_items');
    });
});
