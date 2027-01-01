import { describe, expect, it } from 'vitest';

import { workspaceDocumentSchema } from '../../src/bundle/workspace-document-schema.js';
import { workspaceJsonSchemaText } from '../../src/bundle/workspace-json-schema.js';

const ITEMS = [
    ['HTTP', { kind: 'request', name: 'List', body: { url: '{{baseUrl}}/pets' } }],
    [
        'GraphQL',
        {
            kind: 'graphql',
            name: 'Pets',
            body: {
                url: '{{baseUrl}}/graphql',
                graphql: { query: '{ pets { id } }', variables: '' },
            },
        },
    ],
] as const;

type Item = (typeof ITEMS)[number][1];

const SAID = { summary: 'Every pet', operationId: 'listPets' };

/** The workspace file of one request, with these keys beside those of its body. */
function fileOf(item: Item, keys: Record<string, unknown>): unknown {
    return {
        mandor: 'workspace',
        formatVersion: 1,
        workspace: { name: 'Tienda' },
        app: 'sync',
        collections: [{ name: 'Pets', items: [{ ...item, body: { ...item.body, ...keys } }] }],
    };
}

describe('what an API document says of the operation a request is', () => {
    it.each(ITEMS)('is read with a request of %s, and nobody has to say it', (_name, item) => {
        const said = workspaceDocumentSchema.safeParse(fileOf(item, SAID));
        const unsaid = workspaceDocumentSchema.safeParse(fileOf(item, {}));

        expect([said.success, unsaid.success]).toEqual([true, true]);
        expect(JSON.stringify(said.data)).toContain(
            '"summary":"Every pet","operationId":"listPets"',
        );
    });

    it('is text', () => {
        const read = workspaceDocumentSchema.safeParse(
            fileOf(ITEMS[0][1], { summary: 1, operationId: [] }),
        );

        expect(read.error?.issues.map((issue) => issue.path.join('.'))).toEqual([
            'collections.0.items.0.body.summary',
            'collections.0.items.0.body.operationId',
        ]);
    });

    it('is declared by the schema of HTTP, of GraphQL and of gRPC, each key with what it is', () => {
        const text = workspaceJsonSchemaText();

        expect(text.match(/"The one line an API document says of this operation/gu)).toHaveLength(
            3,
        );
        expect(text.match(/"What an API document calls this operation/gu)).toHaveLength(3);
    });
});
