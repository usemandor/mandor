import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { componentRenamePlaces } from '../../src/named-model/rename-places.js';
import { renameComponent } from '../../src/named-model/rename-component.js';
import { readPins, writePins } from '../../src/pins/pins-file.js';
import { modelsWorkspace } from './models-workspace.js';
import { FILES } from './shop-files.js';

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

beforeEach(async () => {
    workspace = await modelsWorkspace(FILES);
});

afterEach(async () => {
    await workspace.dispose();
});

describe('what a rename of a model touches', () => {
    it('is told before it happens: its two files, their order and every caller', async () => {
        const places = await componentRenamePlaces(
            workspace.root,
            'w1',
            { kind: 'model', name: 'Order' },
            'Purchase',
        );

        expect(places.toSorted()).toEqual(
            [
                'collections/shop/Loose copy.yaml',
                'collections/shop/collection.yaml',
                'collections/shop/create.yaml',
                'connections/chat.yaml',
                'models/Cart.model.yaml',
                'models/Order.model.yaml',
                'models/Purchase.model.yaml',
                'models/models.yaml',
            ].map((path) => `workspaces/w1/${path}`),
        );
    });

    it('keeps the pin of the model, under its new name', async () => {
        const { root } = workspace;

        await writePins(root, 'w1', {
            collections: [],
            docs: [],
            models: ['Cart.model.yaml', 'Order.model.yaml'],
        });
        await renameComponent(root, 'w1', { kind: 'model', name: 'Order' }, 'Purchase');

        expect(await readPins(root, 'w1')).toEqual({
            collections: [],
            docs: [],
            models: ['Cart.model.yaml', 'Purchase.model.yaml'],
        });
    });

    it('writes no pins for someone who pinned nothing', async () => {
        await renameComponent(workspace.root, 'w1', { kind: 'model', name: 'Order' }, 'Purchase');

        expect(await readPins(workspace.root, 'w1')).toBeUndefined();
    });
});
