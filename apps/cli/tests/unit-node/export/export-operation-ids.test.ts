import { writeItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { exportedText } from '../support/export-seed.js';

let fixture: CliFixture;

const documentSchema = z.object({
    paths: z.record(z.string(), z.record(z.string(), z.object({ operationId: z.string() }))),
});

async function request(at: string, method: string, path: string, operationId?: string) {
    await writeItem(fixture.root, WORKSPACE, `shop/${at}`, {
        kind: 'request',
        name: at,
        tags: [],
        body: { method, url: `{{baseUrl}}${path}`, ...(operationId && { operationId }) },
    });
}

beforeEach(async () => {
    fixture = await startCliFixture();
    await fixture.file('shop/collection.yaml', 'name: Shop\n');
    await request('a', 'GET', '/orders');
    await request('b', 'PATCH', '/orders/{id}');
    await request('c', 'GET', '/orders/by-id');
    await request('d', 'GET', '/orders/{id}');
    await request('e', 'POST', '/token', 'getOrders');
});

afterEach(async () => {
    await fixture.stop();
});

describe('the operationId of an exported request that has none', () => {
    it('is spelled from its route, and repeats no other of the document', async () => {
        const text = await exportedText(fixture, 'Payments/Shop', 'openapi', {
            jsonDocument: true,
        });
        const { paths } = documentSchema.parse(JSON.parse(text));
        const ids = Object.values(paths).flatMap((path) =>
            Object.values(path).map(({ operationId }) => operationId),
        );

        expect(ids.toSorted()).toEqual([
            'getOrders',
            'getOrders2',
            'getOrdersById',
            'getOrdersById2',
            'patchOrdersById',
        ]);
        expect(paths['/token']?.['post']?.operationId).toBe('getOrders');
    });
});
