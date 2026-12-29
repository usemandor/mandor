import { afterEach, describe, expect, it } from 'vitest';

import { deleteComponent } from '../../src/named-model/delete-component.js';
import { ModelMissingError } from '../../src/named-model/model-missing-error.js';
import { readModel } from '../../src/named-model/read-model.js';
import { renameComponent } from '../../src/named-model/rename-component.js';
import { modelsWorkspace } from './models-workspace.js';

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

afterEach(async () => {
    await workspace.dispose();
});

// standing-component is what finds the file a rename starts from, and refuses a model that is gone.
describe('a model that is not there', () => {
    it('is told apart from one that cannot be read', async () => {
        workspace = await modelsWorkspace({ 'models/Order.model.yaml': 'schema: [' });
        const { root } = workspace;

        await expect(readModel(root, 'w1', 'Nobody')).rejects.toThrow(ModelMissingError);
        await expect(
            deleteComponent(root, 'w1', { kind: 'model', name: 'Nobody' }),
        ).rejects.toThrow(ModelMissingError);
        await expect(
            renameComponent(root, 'w1', { kind: 'model', name: 'Nobody' }, 'Other'),
        ).rejects.toThrow(ModelMissingError);
        await expect(readModel(root, 'w1', 'Order')).rejects.not.toThrow(ModelMissingError);
    });

    it('is not what a file the disk refuses to delete is taken for', async () => {
        workspace = await modelsWorkspace({ 'models/old/Order.model.yaml/held': '' });

        const order = { kind: 'model' as const, name: 'Order' };

        await expect(deleteComponent(workspace.root, 'w1', order, 'old')).rejects.not.toThrow(
            ModelMissingError,
        );
    });
});

describe('a name two files hold', () => {
    it('is removed from the folder that is told', async () => {
        workspace = await modelsWorkspace({
            'models/Order.model.yaml': 'schema: "{}"\n',
            'models/old/Order.model.yaml': 'schema: "{}"\n',
        });

        await deleteComponent(workspace.root, 'w1', { kind: 'model', name: 'Order' }, 'old');

        await expect(workspace.read('models/old/Order.model.yaml')).rejects.toThrow('ENOENT');
        expect(await workspace.read('models/Order.model.yaml')).toBe('schema: "{}"\n');
    });
});
