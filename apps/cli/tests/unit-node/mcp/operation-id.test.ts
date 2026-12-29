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
const READ = z.object({
    hash: z.string(),
    item: z.looseObject({ operationId: z.string().optional() }),
});
const EXPORTED = z.object({
    partly: z.array(z.object({ why: z.string(), names: z.array(z.string()) })),
});

const DOCUMENT = z.object({
    paths: z.record(
        z.string(),
        z.record(z.string(), z.looseObject({ operationId: z.string().optional() })),
    ),
});

async function created(tool: string, name: string, url: string, operationId: string) {
    return session.json(tool, { parent: 'payments/orders', name, url, operationId }, WRITTEN);
}

async function exported() {
    const path = join(dirname(fixture.root), 'openapi.yaml');
    const answer = await session.json(
        'export_document',
        { id: 'payments/orders', format: 'openapi', path, overwrite: true },
        EXPORTED,
    );
    const { paths } = DOCUMENT.parse(parse(await readFile(path, 'utf8')));

    return { partly: answer.partly, paths };
}

describe('the operationId of a request', () => {
    it.each(['create_request', 'create_graphql_request'])(
        'is taken by %s, read by get_item and written by the export',
        async (tool) => {
            const { id } = await created(tool, 'Named', '{{baseUrl}}/named', 'listNamed');
            const read = await session.json('get_item', { id }, READ);
            const { paths } = await exported();

            expect(read.item.operationId).toBe('listNamed');
            expect(Object.values(paths['/named'] ?? {})[0]?.operationId).toBe('listNamed');
        },
    );

    it('is changed by an update, kept by one that does not name it, and taken away by null', async () => {
        const { id, hash } = await created('create_request', 'Named', '{{baseUrl}}/n', 'first');
        const changed = await session.json(
            'update_request',
            { id, expectedHash: hash, operationId: 'second' },
            WRITTEN,
        );
        const kept = await session.json(
            'update_request',
            { id, expectedHash: changed.hash, method: 'POST' },
            WRITTEN,
        );
        const before = await session.json('get_item', { id }, READ);

        await session.json(
            'update_request',
            { id, expectedHash: kept.hash, operationId: null },
            WRITTEN,
        );

        const after = await session.json('get_item', { id }, READ);

        expect(before.item.operationId).toBe('second');
        expect(after.item).not.toHaveProperty('operationId');
    });

    it('is told when two requests have the same one: only the first keeps it, the other takes its route', async () => {
        await created('create_request', 'First', '{{baseUrl}}/first', 'twice');
        await created('create_request', 'Second', '{{baseUrl}}/second', 'twice');

        const { partly, paths } = await exported();

        expect(partly).toContainEqual({ why: 'operationIdRepeated', names: ['Orders/GET Second'] });
        expect(paths['/first']?.['get']?.operationId).toBe('twice');
        expect(paths['/second']?.['get']?.operationId).toBe('getSecond');
    });
});
