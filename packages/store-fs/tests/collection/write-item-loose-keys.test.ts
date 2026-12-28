import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
    type CollectionItem,
    parseCollectionItem,
    parseHttpSend,
    requestItemBody,
} from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { itemFile } from '../../src/collection/collection-path.js';
import { writeItem } from '../../src/collection/write-item.js';
import { readHashed } from '../../src/disk/read-hashed.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-loose-keys-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('a request saved again by the window', () => {
    /** The window writes the fields of its model: what the file says beside them stays. */
    it('keeps the summary and the operationId its model has no field for', async () => {
        const item: CollectionItem = {
            kind: 'request',
            name: 'Roles',
            tags: [],
            body: {
                method: 'GET',
                url: '{{baseUrl}}/roles',
                summary: 'List roles',
                operationId: 'listRoles',
            },
        };

        await writeItem(root, 'shop', 'api/roles', item);

        const read = await readHashed(itemFile(root, 'shop', 'api/roles'), parseCollectionItem);
        const model = parseHttpSend(read.value);

        await writeItem(root, 'shop', 'api/roles', {
            ...read.value,
            body: requestItemBody({ ...model, url: '{{baseUrl}}/all-roles' }),
        });

        const saved = await readHashed(itemFile(root, 'shop', 'api/roles'), parseCollectionItem);

        expect(saved.value.body).toMatchObject({
            url: '{{baseUrl}}/all-roles',
            summary: 'List roles',
            operationId: 'listRoles',
        });
    });
});
