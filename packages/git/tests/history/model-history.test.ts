import { renameComponent } from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import { childNames } from '../../src/history/child-names.js';
import { listChanges } from '../../src/history/list-changes.js';
import { readChange } from '../../src/history/read-change.js';
import { deletionsOf } from '../../src/undo/deletions-of.js';
import { containersOf, holderOf } from '../../src/undo/places-of-path.js';
import { origins, saved, WS } from '../support/origin.js';

const origin = origins();

const MODELS = `${WS}/models`;
const ORDER = `${MODELS}/Order.model.yaml`;
const LINE = `${MODELS}/Line.model.yaml`;
const PURCHASE = `${MODELS}/Purchase.model.yaml`;
const LEVEL = `${MODELS}/models.yaml`;
const EMPTY = 'schema: ""\n';
const CALL = 'name: Crear pedido\nurl: /a\nbodySchema: \'{"$ref": "Order"}\'\n';
const TYPED = 'schema: \'{"type": "object"}\'\n';
/** A model that calls itself, as a tree does: its text says its own name. */
const TREE = `schema: |-
  {
    "type": "object",
    "properties": { "next": { "$ref": "Order" } }
  }
`;

const EVERY = { show: 'all', query: '', limit: 10 } as const;

async function newest(root: string) {
    const [change] = (await listChanges(root, EVERY)).changes;

    return change;
}

describe('the history of the models', () => {
    it('names each by its file, also two that say the same', async () => {
        const { root } = await origin();
        const id = await saved(root, { [ORDER]: EMPTY, [LINE]: EMPTY });
        const change = await readChange(root, id);

        expect(change?.title).toMatchObject({ verb: 'create', what: 'model', count: 2 });
        expect(change?.files.map(({ kind, name }) => [kind, name])).toEqual([
            ['model', 'Line'],
            ['model', 'Order'],
        ]);

        await saved(root, { [LINE]: null });

        expect((await newest(root))?.title).toMatchObject({ verb: 'delete', name: 'Line' });
        expect(
            (await listChanges(root, { ...EVERY, query: 'line' })).changes.length,
        ).toBeGreaterThan(0);
    });

    it('calls a renamed model a rename, whatever it took along', async () => {
        const { root } = await origin();

        await saved(root, { [ORDER]: TYPED, [`${WS}/collections/orders/create.yaml`]: CALL });
        await saved(root, {
            [ORDER]: null,
            [PURCHASE]: TYPED,
            [`${WS}/collections/orders/create.yaml`]: CALL.replace('Order', 'Purchase'),
        });

        expect((await newest(root))?.title).toMatchObject({
            verb: 'rename',
            what: 'model',
            name: 'Purchase',
            from: 'Order',
        });
    });

    it('calls a model that calls itself a rename too, though its text changed with it', async () => {
        const { root } = await origin();

        await saved(root, { [ORDER]: TREE });
        await renameComponent(root, 'shop', { kind: 'model', name: 'Order' }, 'Purchase');
        await saved(root, {});

        expect((await newest(root))?.title).toMatchObject({
            verb: 'rename',
            what: 'model',
            name: 'Purchase',
            from: 'Order',
        });
    });

    it('tells a shared response by its file, and its rename with what it took along', async () => {
        const { root } = await origin();
        const create = `${WS}/collections/orders/create.yaml`;
        const calling = 'name: Crear pedido\nurl: /a\nexamples:\n  - $ref: NotFound\n';

        await saved(root, {
            [LEVEL]: 'order:\n  - NotFound.response.yaml\n',
            [`${MODELS}/NotFound.response.yaml`]: "status: '404'\n",
            [create]: calling,
        });

        await expect(childNames(root, 'HEAD', LEVEL)).resolves.toEqual(
            new Map([['NotFound.response.yaml', 'NotFound']]),
        );
        expect(holderOf(`${MODELS}/NotFound.response.yaml`)).toEqual({
            file: LEVEL,
            list: 'order',
            key: 'NotFound.response.yaml',
        });

        await renameComponent(root, 'shop', { kind: 'response', name: 'NotFound' }, 'Missing');
        await saved(root, {});

        expect((await newest(root))?.title).toMatchObject({
            verb: 'rename',
            what: 'response',
            name: 'Missing',
            from: 'NotFound',
        });

        await saved(root, { [`${MODELS}/Missing.response.yaml`]: null });

        const gone = await deletionsOf(root, [
            { area: 'response', workspaceId: 'shop', name: 'Missing' },
        ]);

        expect([...gone.values()]).toEqual([[`${MODELS}/Missing.response.yaml`]]);
    });

    it('keeps apart a model that calls itself and a different one that came', async () => {
        const { root } = await origin();

        await saved(root, { [ORDER]: TREE });
        await saved(root, {
            [ORDER]: null,
            [PURCHASE]: TREE.replace('Order', 'Purchase').replace('object', 'array'),
        });

        expect((await newest(root))?.title).toMatchObject({ verb: 'mixed', count: 2 });
    });

    it('keeps a model gone and a different one that came apart', async () => {
        const { root } = await origin();

        await saved(root, { [ORDER]: TYPED });
        await saved(root, { [ORDER]: null, [PURCHASE]: EMPTY });

        expect((await newest(root))?.title).toMatchObject({ verb: 'mixed', count: 2 });
    });

    it('tells a folder of models by its name', async () => {
        const { root } = await origin();
        const id = await saved(root, {
            [`${MODELS}/sales/folder.yaml`]: 'name: Ventas\n',
            [`${MODELS}/sales/Order.model.yaml`]: TYPED,
        });

        expect((await readChange(root, id))?.title).toMatchObject({
            what: 'modelFolder',
            name: 'Ventas',
        });
    });

    it('names what a level of models orders', async () => {
        const { root } = await origin();

        await saved(root, {
            [LEVEL]: 'order:\n  - sales\n  - Order.model.yaml\n',
            [ORDER]: TYPED,
            [`${MODELS}/sales/folder.yaml`]: 'name: Ventas\n',
        });

        await expect(childNames(root, 'HEAD', LEVEL)).resolves.toEqual(
            new Map([
                ['Order.model.yaml', 'Order'],
                ['sales', 'Ventas'],
            ]),
        );
    });

    it('names none of a level at a revision the history does not have', async () => {
        const { root } = await origin();

        await saved(root, { [ORDER]: TYPED });

        await expect(childNames(root, 'no-such-revision', LEVEL)).resolves.toEqual(new Map());
    });

    it('keeps the order of a model under its file name, in the file of its level', () => {
        expect(holderOf(ORDER)).toEqual({ file: LEVEL, list: 'order', key: 'Order.model.yaml' });
        expect(containersOf(`${MODELS}/sales/Order.model.yaml`)).toEqual([
            `${WS}/workspace.yaml`,
            `${MODELS}/sales/folder.yaml`,
        ]);
    });

    it('finds what deleted a model and a folder of models', async () => {
        const { root } = await origin();
        const folder = `${MODELS}/sales/folder.yaml`;

        await saved(root, { [ORDER]: TYPED, [folder]: 'name: Ventas\n' });

        const gone = await saved(root, { [ORDER]: null, [folder]: null });
        const thing = { area: 'model', workspaceId: 'shop' } as const;

        await expect(deletionsOf(root, [{ ...thing, name: 'Order' }])).resolves.toEqual(
            new Map([[gone, [ORDER]]]),
        );
        await expect(deletionsOf(root, [{ ...thing, name: 'sales' }])).resolves.toEqual(
            new Map([[gone, [folder]]]),
        );
    });
});
