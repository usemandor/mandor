// The shared responses in the workspace file: once each, beside the models, and the requests say
// their names.
import type { WorkspaceData } from '@mandor/interop-core';
import { workspaceBundleSchema } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { documentsOf } from '../../src/mandor/export/documents-of.js';
import { mandorFormatFor } from '../../src/index.js';
import { readBack } from '../conformance/support/read-back.js';

const DENIED = {
    status: '401',
    contentType: 'application/json',
    body: '{"code":"denied"}',
    description: 'Without a session.',
    responseDescription: 'Who you are is not known.',
    headers: [{ name: 'WWW-Authenticate', value: 'Bearer', description: 'How to ask' }],
    cookies: [{ name: 'session', value: '', httpOnly: true, secure: true }],
    schema: '{"type":"object"}',
};

const SETTINGS = { variables: [], headers: [], auth: undefined };

const DATA: WorkspaceData = {
    name: 'Shop',
    connections: [],
    environments: [],
    auth: undefined,
    globals: [],
    docs: [],
    graphqlSchemas: [],
    collections: [
        {
            name: 'orders',
            settings: SETTINGS,
            folders: [],
            items: [
                {
                    kind: 'request',
                    name: 'list',
                    tags: [],
                    body: {
                        method: 'GET',
                        examples: [{ name: 'Denied', ...DENIED, $ref: 'Denied' }],
                    },
                },
            ],
        },
    ],
    responses: [
        { name: 'Denied', ...DENIED, folder: ['Errors'] },
        { name: 'Unused', status: '503', contentType: '', body: '' },
    ],
};

describe('the workspace file of a workspace with shared responses', () => {
    it('writes each response once and only its name in the requests', () => {
        const [file] = documentsOf(DATA, 'sync');
        const written = workspaceBundleSchema.parse(file?.document);

        expect(written.responses.map(({ name }) => name)).toEqual(['Denied', 'Unused']);
        expect(written.collections[0]?.items[0]?.body['examples']).toEqual([{ $ref: 'Denied' }]);
    });

    it('comes back as it was', async () => {
        const back = await readBack(mandorFormatFor('sync'), 'sync', DATA);

        expect(back.responses).toEqual(DATA.responses);
        expect(back.collections[0]?.items[0]?.body['examples']).toEqual(
            DATA.collections[0]?.items[0]?.body['examples'],
        );
    });
});
