import { recordAt, type WorkspaceData, workspaceToIr } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { irToDocument } from '../../../src/openapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/openapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/openapi/import/import-resources.js';

const SETTINGS = { variables: [], headers: [] };

const FAILED = {
    name: 'Failed',
    status: 'default',
    contentType: 'application/json',
    body: '{"code":1}',
};

function request(name: string, examples?: (typeof FAILED)[]) {
    const body = { method: 'GET', url: `http://x.test/${name}`, ...(examples && { examples }) };

    return { kind: 'request', name, tags: [], body };
}

/** Two requests that take the response of their collection, and one that writes it itself. */
const DATA: WorkspaceData = {
    name: 'W',
    connections: [],
    environments: [],
    docs: [],
    globals: [],
    collections: [
        {
            name: 'C',
            settings: { ...SETTINGS, responses: [FAILED] },
            folders: [],
            items: [request('a'), request('b')],
        },
        {
            name: 'D',
            settings: SETTINGS,
            folders: [],
            items: [request('own', [FAILED])],
        },
    ],
};

function exported(): Record<string, unknown> {
    return irToDocument(workspaceToIr(DATA));
}

describe('a common response with no description', () => {
    it('says its name, as the same response written on a request does', () => {
        const document = exported();
        const shared = recordAt(recordAt(document, 'components'), 'responses');
        const own = recordAt(recordAt(recordAt(document, 'paths'), '/own'), 'get');

        expect(recordAt(shared, 'Failed')['description']).toBe('Failed');
        expect(recordAt(recordAt(own, 'responses'), 'default')['description']).toBe('Failed');
    });

    it('comes back without a description that only repeats its name', async () => {
        const read = await documentToInterop(JSON.stringify(exported()));
        const resources = importResourcesOf(read, 'workspace');
        const levels = resources.flatMap(({ fields }) => {
            const responses = fields['responses'];

            return Array.isArray(responses) ? [responses] : [];
        });

        expect(levels).toEqual([[expect.objectContaining({ name: 'Failed' })]]);
        expect(levels[0]?.[0]).not.toHaveProperty('description');
        expect(levels[0]?.[0]).not.toHaveProperty('responseDescription');
    });
});
