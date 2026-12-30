import {
    type InteropFormat,
    type OutlineNode,
    type WorkspaceData,
    type WorkspaceFolderNode,
    workspaceOutline,
} from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { insomniaFormat, openapiFormat, postmanFormat, brunoFormat } from '../../../src/index.js';
import { readBack } from '../../conformance/support/read-back.js';

const META = {
    type: 'integer',
    default: '2',
    enumValues: '1, 2',
    min: '1',
    max: '5',
    deprecated: true,
    required: true,
};

const ROW = { key: 'page', value: '2', enabled: true, meta: META };

const FIELDS = { method: 'GET', url: 'https://a.test/list', query: [ROW] };

const DATA: WorkspaceData = {
    name: 'Shop',
    connections: [],
    environments: [],
    globals: [],
    docs: [],
    collections: [
        {
            name: 'API',
            settings: { variables: [], headers: [] },
            folders: [],
            items: [{ kind: 'request', name: 'List', tags: [], body: FIELDS }],
        },
    ],
};

function firstItem(level: WorkspaceFolderNode): WorkspaceFolderNode['items'][number] | undefined {
    return level.items[0] ?? level.folders.map(firstItem).find((item) => item !== undefined);
}

/** The query row the import of what the format writes of `DATA` saves. */
async function rowBack(format: InteropFormat): Promise<Record<string, unknown>> {
    const back = await readBack(format, 'sync', DATA);
    const item = back.collections.map(firstItem).find((found) => found !== undefined);
    const [row] = (item?.body['query'] ?? []) as Record<string, unknown>[];

    return row ?? {};
}

/** Every loss the export says of anything in `DATA`. */
function lossesIn(nodes: readonly OutlineNode[]): string[] {
    return nodes.flatMap(({ unkept = [], children }) => [...unkept, ...lossesIn(children)]);
}

function noteOf(format: InteropFormat): string[] {
    return lossesIn(workspaceOutline(DATA, format.unwritten, format.unkept));
}

describe('the type and whether it is required of a row, out and back in', () => {
    it('come back from OpenAPI, which says so of no row', async () => {
        const row = await rowBack(openapiFormat);

        expect(row['required']).toBe(true);
        expect(JSON.parse(String(row['schema']))).toEqual({
            type: 'integer',
            default: 2,
            enum: [1, 2],
            minimum: 1,
            maximum: 5,
            deprecated: true,
        });
        expect(noteOf(openapiFormat)).not.toContain('lineDetailsDropped');
    });

    it.each([postmanFormat, insomniaFormat, brunoFormat])(
        'do not from $label, which says so',
        async (format) => {
            const row = await rowBack(format);

            expect(row['key']).toBe('page');
            expect(row).not.toHaveProperty('meta');
            expect(row).not.toHaveProperty('schema');
            expect(row['required']).not.toBe(true);
            expect(noteOf(format)).toContain('lineDetailsDropped');
        },
    );
});
