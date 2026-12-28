import { parseRequestItem, type RequestItem } from '@mandor/schema';
import { readItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { exportedText } from '../support/export-seed.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.object({ id: z.string(), hash: z.string() });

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

/** The request the app reads from the file of an id the tool answered. */
async function requestAt(id: string): Promise<RequestItem> {
    return parseRequestItem(
        await readItem(fixture.root, WORKSPACE, id.replace(`${WORKSPACE}/`, '')),
    );
}

describe('the path params of a url an agent writes', () => {
    it('writes `:id` for a url sent with the braces of OpenAPI, on a create and an edit', async () => {
        const made = await session.json(
            'create_request',
            { parent: 'payments/orders', name: 'Braced', url: '{{baseUrl}}/orders/{id}?q={x}' },
            WRITTEN,
        );

        expect((await requestAt(made.id)).url).toBe('{{baseUrl}}/orders/:id?q={x}');

        await session.json(
            'update_request',
            { id: made.id, expectedHash: made.hash, url: '{{baseUrl}}/files/{name}.{ext}' },
            WRITTEN,
        );

        expect((await requestAt(made.id)).url).toBe('{{baseUrl}}/files/:name.:ext');
    });

    it('gives each `:name` of a url it writes a row, so the export declares it', async () => {
        const made = await session.json(
            'create_request',
            { parent: 'payments/orders', name: 'Get user', url: '{{baseUrl}}/users/:id' },
            WRITTEN,
        );

        expect((await requestAt(made.id)).pathParams).toEqual([
            { enabled: true, key: 'id', value: '' },
        ]);

        const text = await exportedText(fixture, 'Payments/Orders', 'openapi', {
            jsonDocument: true,
        });

        expect(JSON.parse(text)).toMatchObject({
            paths: { '/users/{id}': { get: { parameters: [{ name: 'id', in: 'path' }] } } },
        });
    });

    it('keeps the rows sent with a url, and adds the ones an edit of the url leaves out', async () => {
        const made = await session.json(
            'create_request',
            {
                parent: 'payments/orders',
                name: 'Get order',
                url: '{{baseUrl}}/orders/:id',
                pathParams: [{ key: 'id', value: '7' }],
            },
            WRITTEN,
        );

        await session.json(
            'update_request',
            { id: made.id, expectedHash: made.hash, url: '{{baseUrl}}/shops/:shop/{line}' },
            WRITTEN,
        );

        expect((await requestAt(made.id)).pathParams).toEqual([
            { enabled: true, key: 'id', value: '7' },
            { enabled: true, key: 'shop', value: '' },
            { enabled: true, key: 'line', value: '' },
        ]);
    });
});
