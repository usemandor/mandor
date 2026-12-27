import type { WorkspaceData, WorkspaceFolderNode } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { openapiFormat } from '../../../src/index.js';
import { documentsOf } from '../../../src/openapi/export/documents-of.js';
import { readBack } from '../../conformance/support/read-back.js';

function workspace(name: string, extra: Record<string, unknown> = {}): WorkspaceData {
    const url = 'https://api.tienda.test/access/roles';

    return {
        name: 'Tienda',
        connections: [],
        environments: [],
        globals: [],
        docs: [],
        collections: [
            {
                name: 'API',
                settings: { variables: [], headers: [] },
                folders: [],
                items: [
                    { kind: 'request', name, tags: [], body: { method: 'GET', url, ...extra } },
                ],
            },
        ],
    };
}

/** The first request of a level or of the folders below it: the import may open one. */
function firstItem(level: WorkspaceFolderNode): WorkspaceFolderNode['items'][number] | undefined {
    return level.items[0] ?? level.folders.map(firstItem).find((item) => item !== undefined);
}

/** The operation written from `data`, and the item the import of that document saves. */
async function roundTrip(data: WorkspaceData) {
    const [first] = documentsOf(data);
    const back = await readBack(openapiFormat, 'sync', data);
    const [again] = documentsOf(back);
    const item = back.collections.map(firstItem).find((found) => found !== undefined);

    return { first: first?.document, again: again?.document, item };
}

/** Where the document says the summary of the one operation. */
const SUMMARY = ['paths', '/access/roles', 'get', 'summary'];

describe('the summary of an operation, out and back in', () => {
    it('is not written for a request named by its path, and stays unwritten', async () => {
        const { first, again } = await roundTrip(workspace('/access/roles'));

        expect(first).toHaveProperty(SUMMARY.slice(0, -1));
        expect(first).not.toHaveProperty(SUMMARY);
        expect(again).toHaveProperty(SUMMARY.slice(0, -1));
        expect(again).not.toHaveProperty(SUMMARY);
    });

    it('gives the request its name, which keeps it only once', async () => {
        const data = workspace('List roles', { summary: 'List roles' });
        const { first, again, item } = await roundTrip(data);

        expect(first).toHaveProperty(SUMMARY, 'List roles');
        expect(again).toHaveProperty(SUMMARY, 'List roles');
        expect(item?.name).toBe('List roles');
        expect(item?.body).not.toHaveProperty('summary');
    });

    it('is kept when the name it gives would not write it again', async () => {
        const data = workspace('/access/roles', { summary: '/access/roles' });
        const { again, item } = await roundTrip(data);

        expect(again).toHaveProperty(SUMMARY, '/access/roles');
        expect(item?.body).toMatchObject({ summary: '/access/roles' });
    });
});
