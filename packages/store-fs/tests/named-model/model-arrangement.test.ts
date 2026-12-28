import { afterEach, describe, expect, it } from 'vitest';

import { createModel } from '../../src/named-model/create-model.js';
import {
    createModelFolder,
    deleteModelFolder,
    moveModelNode,
    orderModelLevel,
    readModelTree,
    renameModelFolder,
} from '../../src/named-model/model-arrangement.js';
import { modelsSpace } from '../../src/named-model/models-space.js';
import { modelsWorkspace } from './models-workspace.js';

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

afterEach(async () => {
    await workspace.dispose();
});

describe('the models of a workspace, arranged', () => {
    it('sit in folders a person names, moves and orders', async () => {
        workspace = await modelsWorkspace();

        const { root } = workspace;

        await createModelFolder(root, 'w1', '', { id: 'sales', name: 'Sales' });
        await createModel(root, 'w1', { name: 'Zeta', description: 'Last' });
        await createModel(root, 'w1', { name: 'Order' });
        await createModel(root, 'w1', { name: 'Line', folder: 'sales' });
        await moveModelNode(root, 'w1', { from: 'Order.model.yaml', parent: 'sales' });
        await orderModelLevel(root, 'w1', '', ['Zeta.model.yaml', 'sales']);
        await renameModelFolder(root, 'w1', 'sales', 'Selling');

        expect(await readModelTree(root, 'w1')).toEqual([
            {
                kind: 'model',
                path: 'Zeta.model.yaml',
                name: 'Zeta',
                title: 'Zeta',
                description: 'Last',
            },
            {
                kind: 'folder',
                path: 'sales',
                title: 'Selling',
                children: [
                    { kind: 'model', path: 'sales/Line.model.yaml', name: 'Line', title: 'Line' },
                    {
                        kind: 'model',
                        path: 'sales/Order.model.yaml',
                        name: 'Order',
                        title: 'Order',
                    },
                ],
            },
        ]);
        expect(await workspace.read('models/models.yaml')).toContain('- sales');

        await deleteModelFolder(root, 'w1', 'sales');

        expect(await readModelTree(root, 'w1')).toHaveLength(1);
    });

    it('marks the copy of a name and keeps one nobody can read', async () => {
        workspace = await modelsWorkspace({
            'models/Order.model.yaml': 'schema: [',
            'models/sales/order.model.yaml': 'schema: x\n',
        });

        expect(await readModelTree(workspace.root, 'w1')).toEqual([
            { kind: 'model', path: 'Order.model.yaml', name: 'Order', title: 'Order' },
            {
                kind: 'folder',
                path: 'sales',
                title: 'sales',
                children: [
                    {
                        kind: 'model',
                        path: 'sales/order.model.yaml',
                        name: 'order',
                        title: 'order',
                        duplicate: true,
                    },
                ],
            },
        ]);
        expect(() => {
            modelsSpace('/repo', 'w1').kind.assertFile('a/b');
        }).toThrow('a/b');
    });
});
