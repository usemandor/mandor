import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { fingerprintOf, type ImportPlanEntry } from '@mandor/interop-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { workspaceDataOf } from '../../src/export/workspace-data-of.js';
import { existingResourcesOf } from '../../src/import/import-existing.js';
import type { WritableEntry } from '../../src/import/writable-entry.js';
import { removeEntry, writeEntry } from '../../src/import/write-entry.js';
import { createWorkspace, listGrpcDefinitions, writeRepoTree } from '../../src/index.js';
import { WHOLE } from '../export/support/ask.js';

const origin = { kind: 'mandor', sourceId: 'shop', fingerprint: 'f1' } as const;
const FILES = [{ path: 'shop.proto', text: 'syntax = "proto3";\r\n' }];

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-grpc-entry-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function entryOf(route: string, fields: Record<string, unknown>): WritableEntry {
    return {
        class: 'add',
        place: 'grpc-definition',
        route,
        name: 'Orders',
        selected: true,
        resource: {
            place: 'grpc-definition',
            itemKind: null,
            route: 'orders',
            name: 'Orders',
            fields,
            origin,
            degradations: [],
        },
    };
}

describe('a gRPC definition an import writes', () => {
    it('lands on the id the plan chose, claimed by the import, and leaves with its texts', async () => {
        await writeEntry(root, 'shop', entryOf('orders-2', { name: 'Orders', files: FILES }));

        expect((await workspaceDataOf(root, 'shop', WHOLE)).grpcDefinitions).toEqual([
            { id: 'orders-2', name: 'Orders', files: FILES, origin },
        ]);

        const seen = await existingResourcesOf(root, 'shop');

        expect(seen.filter((each) => each.place === 'grpc-definition')).toEqual([
            {
                place: 'grpc-definition',
                route: 'orders-2',
                name: 'Orders',
                origin,
                fingerprint: fingerprintOf({ name: 'Orders', files: FILES }),
            },
        ]);
    });

    it('is refused without its files', async () => {
        await expect(
            writeEntry(root, 'shop', entryOf('orders', { name: 'Orders' })),
        ).rejects.toThrow(/files/u);
    });

    it('is taken away when the import no longer carries it', async () => {
        const removal: ImportPlanEntry = {
            class: 'removal',
            place: 'grpc-definition',
            route: 'orders',
            name: 'Orders',
            resource: null,
            selected: true,
        };

        await writeEntry(root, 'shop', entryOf('orders', { name: 'Orders', files: FILES }));
        await removeEntry(root, 'shop', removal);

        expect((await listGrpcDefinitions(root, 'shop')).definitions).toEqual([]);
    });
});
