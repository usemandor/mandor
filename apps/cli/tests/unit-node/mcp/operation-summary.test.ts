import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { parse } from 'yaml';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('request', seedOrders);

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

const WRITTEN = z.object({ id: z.string(), hash: z.string() });
const READ = z.object({ item: z.looseObject({ summary: z.string().optional() }) });
const DOCUMENT = z.object({
    paths: z.record(
        z.string(),
        z.record(z.string(), z.looseObject({ summary: z.string().optional() })),
    ),
});

async function created(name: string, path: string, summary?: string) {
    const request = { parent: 'payments/orders', name, url: `{{baseUrl}}${path}`, summary };

    return session.json('create_request', request, WRITTEN);
}

async function summaryOf(path: string): Promise<string | undefined> {
    const file = join(dirname(fixture.root), 'openapi.yaml');

    await session.json(
        'export_document',
        { id: 'payments/orders', format: 'openapi', path: file, overwrite: true },
        z.looseObject({}),
    );

    return DOCUMENT.parse(parse(await readFile(file, 'utf8'))).paths[path]?.['get']?.summary;
}

describe('the summary of a request', () => {
    it('is taken by create and update, read by get_item and written by the export', async () => {
        const { id, hash } = await created('/roles', '/roles', 'List every role');
        const first = await summaryOf('/roles');

        await session.json(
            'update_request',
            { id, expectedHash: hash, summary: 'List roles' },
            WRITTEN,
        );

        const read = await session.json('get_item', { id }, READ);

        expect(first).toBe('List every role');
        expect(read.item.summary).toBe('List roles');
        await expect(summaryOf('/roles')).resolves.toBe('List roles');
    });

    it('is the name when none was written, unless the name only says the route', async () => {
        await created('List users', '/users');
        await created('GET /groups', '/groups');

        await expect(summaryOf('/users')).resolves.toBe('List users');
        await expect(summaryOf('/groups')).resolves.toBeUndefined();
    });
});
