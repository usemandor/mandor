import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { parsedDocument } from '../../src/disk/parsed-document.js';
import { modelUses } from '../../src/named-model/model-uses.js';
import { schemaTextsOf } from '../../src/named-model/schema-texts.js';
import { modelsWorkspace } from './models-workspace.js';
import { FILES, REQUEST } from './shop-files.js';

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

beforeEach(async () => {
    workspace = await modelsWorkspace(FILES);
});

afterEach(async () => {
    await workspace.dispose();
});

describe('where a model is used', () => {
    it('says the method of the request that calls it, and of nothing else', async () => {
        const create = `${REQUEST}method: POST\n`;
        const own = await modelsWorkspace({ ...FILES, 'collections/shop/create.yaml': create });
        const uses = await modelUses(own.root, 'w1', 'Order');

        await own.dispose();

        expect(
            uses.flatMap(({ name, mark }) => (mark === undefined ? [] : [[name, mark]])),
        ).toEqual([['Create order', 'POST']]);
    });

    it('answers each file that calls it, with the places inside', async () => {
        const uses = await modelUses(workspace.root, 'w1', 'Order');

        expect(uses).toEqual([
            {
                entity: { area: 'collections', workspaceId: 'w1', path: 'shop' },
                name: 'Shop',
                at: [
                    '/headers/X-Shop/schema',
                    '/responses/Unauthorized/schema',
                    '/responses/Unauthorized/headers/X-Trace/schema',
                ],
                rewritten: true,
            },
            {
                entity: { area: 'collections', workspaceId: 'w1', path: 'shop/create' },
                name: 'Create order',
                at: [
                    '/bodySchema',
                    '/headers/X-Order/schema',
                    '/examples/Created/schema',
                    '/examples/Created/request/query/0/schema',
                    '/responseSchemas/404',
                ],
                rewritten: true,
            },
            {
                entity: { area: 'connection', workspaceId: 'w1', id: 'chat' },
                name: 'Chat',
                at: ['/headers/X-Chat/schema'],
                rewritten: true,
            },
            {
                entity: { area: 'model', workspaceId: 'w1', name: 'Cart' },
                name: 'Cart',
                at: ['/schema'],
                rewritten: true,
            },
            {
                entity: { area: 'model', workspaceId: 'w1', name: 'Order' },
                name: 'Order',
                at: ['/schema'],
                rewritten: true,
            },
        ]);
        expect(await modelUses(workspace.root, 'w1', 'Nobody')).toEqual([]);
    });

    it('answers the scripts that name it as uses a rename leaves as they are', async () => {
        const script = 'mandor.response.to.have.jsonSchema({ $ref: "Line" });';
        const scripts = `scripts:\n  onResponse:\n    source: '${script}'\n`;

        await workspace.dispose();
        workspace = await modelsWorkspace({
            'collections/shop/collection.yaml': `name: Shop\n${scripts}`,
            'collections/shop/add.yaml': `kind: request\nname: Add\nbodySchema: '{"$ref": "Line"}'\n${scripts}`,
        });

        const collections = { area: 'collections', workspaceId: 'w1' };
        const source = ['/scripts/onResponse/source'];
        const add = { entity: { ...collections, path: 'shop/add' }, name: 'Add' };

        expect(await modelUses(workspace.root, 'w1', 'Line')).toEqual([
            { ...add, at: ['/bodySchema'], rewritten: true },
            { ...add, at: source, rewritten: false },
            {
                entity: { ...collections, path: 'shop' },
                name: 'Shop',
                at: source,
                rewritten: false,
            },
        ]);
    });

    it('reads the texts that are schemas and no other, through the aliases of a hand', () => {
        const document = parsedDocument(
            [
                'body: &call \'{"$ref": "Order"}\'',
                'schema:',
                '  type: object',
                'list: [null, a]',
                "responseSchemas: { '200': { type: object } }",
                'bodySchema: *call',
                '',
            ].join('\n'),
        );

        expect(schemaTextsOf(document).map(({ at }) => at)).toEqual(['/bodySchema']);
    });

    it('answers for several models in one pass, each file once with every place', async () => {
        await workspace.dispose();
        workspace = await modelsWorkspace({
            'collections/shop/both.yaml': `kind: request\nname: Both\nbodySchema: '{"$ref": "A"}'\nresponseSchemas: {'200': '{"$ref": "B"}'}\n`,
            'collections/shop/other.yaml': `kind: request\nname: Other\nbodySchema: '{"$ref": "C"}'\n`,
        });

        const uses = await modelUses(workspace.root, 'w1', ['A', 'B']);

        expect(uses.map(({ name, at }) => [name, at])).toEqual([
            ['Both', ['/bodySchema', '/responseSchemas/200']],
        ]);
    });
});
