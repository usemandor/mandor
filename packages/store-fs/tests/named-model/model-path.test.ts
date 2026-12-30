import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
    folderOfComponent,
    componentFile,
    modelLevelFile,
    modelPlaces,
    componentRepoPath,
} from '../../src/named-model/model-path.js';
import { readModelAt } from '../../src/named-model/read-model.js';
import { modelTextWith } from '../../src/named-model/write-model.js';
import { modelsWorkspace } from './models-workspace.js';

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

afterEach(async () => {
    await workspace.dispose();
});

describe('where the files of the models are', () => {
    it('finds a model in its folder and names it as the history does', async () => {
        workspace = await modelsWorkspace({ 'models/sales/Order.model.yaml': 'schema: ""\n' });
        const { root } = workspace;

        expect(folderOfComponent(root, 'w1', { kind: 'model', name: 'Order' })).toBe('sales');
        expect(componentRepoPath(root, 'w1', { kind: 'model', name: 'Order' })).toBe(
            'workspaces/w1/models/sales/Order.model.yaml',
        );
        expect(modelLevelFile(root, 'w1', '')).toBe(
            join(root, 'workspaces', 'w1', 'models', 'models.yaml'),
        );
        expect(modelPlaces(root, 'w1', 'sales')).toEqual(['workspaces/w1/models/sales']);
        expect(componentFile(root, 'w1', { kind: 'model', name: 'Order' })).toBe(
            join(root, 'workspaces', 'w1', 'models', 'sales', 'Order.model.yaml'),
        );
        await expect(readModelAt(root, 'w1', 'sales/Order.model.yaml')).resolves.toBe(
            'schema: ""\n',
        );
    });
});

describe('the text a change makes of a model', () => {
    it('keeps what was written by hand and takes out an emptied description', async () => {
        workspace = await modelsWorkspace();
        const base = 'description: Old\n# mine\nschema: |\n  {}\n';

        expect(modelTextWith(base, { description: '' })).toBe('# mine\nschema: |\n  {}\n');
        expect(modelTextWith(base, {})).toBe(base);
    });
});
