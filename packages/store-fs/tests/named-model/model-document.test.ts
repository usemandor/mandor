import { afterEach, describe, expect, it } from 'vitest';

import { FileReadError } from '../../src/disk/file-read-error.js';
import { readModelDocument } from '../../src/named-model/model-document.js';
import { modelsWorkspace } from './models-workspace.js';

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

afterEach(async () => {
    await workspace.dispose();
});

describe('the file of a model', () => {
    it('is found by the name of the model, in the folder that holds it', async () => {
        workspace = await modelsWorkspace({ 'models/sales/Order.model.yaml': 'schema: "{}"\n' });

        const { file, value } = await readModelDocument(workspace.root, 'w1', 'Order');

        expect(file).toBe(workspace.at('models/sales/Order.model.yaml'));
        expect(value.schema).toBe('{}');
    });

    it('is refused when nobody can read it', async () => {
        workspace = await modelsWorkspace({ 'models/Order.model.yaml': 'schema: [\n' });

        await expect(readModelDocument(workspace.root, 'w1', 'Order')).rejects.toThrow(
            FileReadError,
        );
    });
});
