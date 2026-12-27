import { documentYamlOf, type WorkspaceData } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { openapiFormat } from '../../../src/index.js';
import { parseOpenapiDocument } from '../../../src/openapi/document/parse-openapi-document.js';
import { documentsOf } from '../../../src/openapi/export/documents-of.js';
import { readBack } from '../../conformance/support/read-back.js';

function environment(name: string, authUrl: string) {
    return {
        id: name,
        name,
        variables: [{ name: 'authUrl', value: authUrl, enabled: true, secret: false }],
    };
}

const WORKSPACE: WorkspaceData = {
    name: 'Access',
    connections: [],
    environments: [
        environment('Local', 'http://localhost:4000'),
        environment('Production', 'https://auth.access.test'),
    ],
    globals: [],
    docs: [],
    collections: [
        {
            name: 'Auth',
            settings: {
                variables: [
                    { name: 'baseUrl', value: '{{authUrl}}', enabled: true, secret: false },
                ],
                headers: [],
            },
            folders: [],
            items: [
                {
                    kind: 'request',
                    name: 'roles',
                    tags: [],
                    body: { method: 'GET', url: '{{baseUrl}}/roles' },
                },
            ],
        },
    ],
};

function documentOf(workspace: WorkspaceData): Record<string, unknown> {
    const [file] = documentsOf(workspace);

    return file?.document ?? {};
}

describe('the servers of a base that names a variable of the environment', () => {
    const document = documentOf(WORKSPACE);

    it('offers one server per environment, in a document a validator accepts', async () => {
        expect(document['servers']).toEqual([
            { url: 'http://localhost:4000', description: 'Local' },
            { url: 'https://auth.access.test', description: 'Production' },
        ]);
        await expect(parseOpenapiDocument(documentYamlOf(document))).resolves.toBeTruthy();
    });

    it('reads the addresses back and writes them the same from then on', async () => {
        const back = await readBack(openapiFormat, 'sync', WORKSPACE);
        const again = await readBack(openapiFormat, 'sync', back);

        expect(documentOf(back)['servers']).toEqual([
            { url: 'http://localhost:4000', description: 'localhost:4000' },
        ]);
        expect(documentOf(again)).toEqual(documentOf(back));
    });
});
