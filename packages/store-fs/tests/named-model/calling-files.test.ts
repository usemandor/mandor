import { afterEach, describe, expect, it } from 'vitest';

import { callingFiles } from '../../src/named-model/calling-files.js';
import { modelsWorkspace } from './models-workspace.js';
import { FILES } from './shop-files.js';

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

afterEach(async () => {
    await workspace.dispose();
});

describe('the files that call a model', () => {
    it('are found in collections, connections and models, in one stable order', async () => {
        workspace = await modelsWorkspace(FILES);

        const found = await callingFiles(workspace.root, 'w1', 'Order');

        expect(found.map(({ path }) => path.slice('workspaces/w1/'.length))).toEqual([
            'collections/shop/Loose copy.yaml',
            'collections/shop/collection.yaml',
            'collections/shop/create.yaml',
            'connections/chat.yaml',
            'models/Cart.model.yaml',
            'models/Order.model.yaml',
        ]);
    });
});
