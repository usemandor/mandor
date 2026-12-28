import { afterEach, describe, expect, it } from 'vitest';

import { callingFiles, writtenRefs } from '../../src/named-model/calling-files.js';
import { unreadableModels } from '../../src/named-model/read-model.js';
import { modelsWorkspace } from './models-workspace.js';
import { FILES } from './shop-files.js';

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

afterEach(async () => {
    await workspace.dispose();
});

describe('the files that call a model', () => {
    it('are found in collections, connections and models, in one stable order', async () => {
        workspace = await modelsWorkspace(FILES);

        const found = await callingFiles(workspace.root, 'w1', ['Order']);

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

describe('every schema of a workspace that writes a `$ref`', () => {
    it('is told by its file and place, whatever it calls, and none of a file without one', async () => {
        workspace = await modelsWorkspace({
            'collections/shop/create.yaml': 'kind: request\nbodySchema: \'{"$ref": "A"}\'\n',
            'collections/shop/plain.yaml': "kind: request\nbodySchema: '{}'\n",
            'models/Cart.model.yaml': 'schema: \'{"items": {"$ref": "B"}}\'\n',
            'models/Broken.model.yaml': 'schema: ["$ref"\n',
        });

        await expect(writtenRefs(workspace.root, 'w1')).resolves.toEqual([
            {
                path: 'workspaces/w1/collections/shop/create.yaml',
                at: '/bodySchema',
                text: '{"$ref": "A"}',
            },
            {
                path: 'workspaces/w1/models/Cart.model.yaml',
                at: '/schema',
                text: '{"items": {"$ref": "B"}}',
            },
        ]);
        const unread = await unreadableModels(workspace.root, 'w1');

        expect(unread.map(({ path }) => path)).toEqual([workspace.at('models/Broken.model.yaml')]);
    });
});
