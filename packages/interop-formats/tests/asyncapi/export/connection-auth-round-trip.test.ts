import { documentYamlOf, type WorkspaceData, workspaceToIr } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { parseAsyncapiDocument } from '../../../src/asyncapi/document/parse-asyncapi-document.js';
import { irToDocument } from '../../../src/asyncapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';

const DATA: WorkspaceData = {
    name: 'Pasarela',
    connections: [
        {
            id: 'live',
            name: 'live',
            transport: 'websocket',
            url: 'wss://a.test/live',
            headers: [],
            environmentId: null,
            auth: { type: 'bearer', token: 'literal-token', prefix: '' },
        },
    ],
    environments: [],
    globals: [],
    docs: [],
    collections: [],
};

describe('the auth of a connection that leaves and comes back', () => {
    const document = irToDocument(workspaceToIr(DATA));

    it('is a security scheme of its server in a document the official parser reads', async () => {
        const text = documentYamlOf(document);

        await expect(parseAsyncapiDocument(text)).resolves.toBeTruthy();
        expect(text).toContain('securitySchemes');
        expect(text).not.toContain('literal-token');
    });

    it('is the kind of auth the connection comes back with', async () => {
        const resources = importResourcesOf(await documentToInterop(JSON.stringify(document)));
        const connection = resources.find(({ place }) => place === 'connection');

        expect(connection?.fields['auth']).toMatchObject({ type: 'bearer' });
    });

    /** With nothing said, the connection would send the auth of whatever workspace it enters. */
    it('comes back with no auth when the person chose none, and inherits when nobody chose', async () => {
        const chosen = { open: { type: 'none' as const }, plain: undefined };
        const connections = DATA.connections.flatMap((live) =>
            Object.entries(chosen).map(([name, auth]) => ({ ...live, id: name, name, auth })),
        );
        const written = JSON.stringify(irToDocument(workspaceToIr({ ...DATA, connections })));
        const resources = importResourcesOf(await documentToInterop(written));
        const auths = resources
            .filter(({ place }) => place === 'connection')
            .map(({ name, fields }) => [name, fields['auth']]);

        expect(auths).toEqual([
            ['open', { type: 'none' }],
            ['plain', undefined],
        ]);
    });
});
