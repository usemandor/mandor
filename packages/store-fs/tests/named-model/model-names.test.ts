import { afterEach, describe, expect, it } from 'vitest';

import { isFileTaken } from '../../src/named-model/model-names.js';
import { modelsSpace } from '../../src/named-model/models-space.js';
import { modelsWorkspace } from './models-workspace.js';

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

afterEach(async () => {
    await workspace.dispose();
});

describe('the name of a model', () => {
    it('is taken by one of any folder and any case', async () => {
        workspace = await modelsWorkspace({ 'models/sales/Order.model.yaml': 'schema: "{}"\n' });

        const space = modelsSpace(workspace.root, 'w1');

        await expect(isFileTaken(space, 'ORDER.model.yaml')).resolves.toBe(true);
        await expect(isFileTaken(space, 'Line.model.yaml')).resolves.toBe(false);
    });
});
