import { afterEach, describe, expect, it } from 'vitest';

import { NameTakenError } from '../../src/collection/name-taken-error.js';
import { FileReadError } from '../../src/disk/file-read-error.js';
import { createModel } from '../../src/named-model/create-model.js';
import { deleteComponent } from '../../src/named-model/delete-component.js';
import { readModel, readModelSchemas } from '../../src/named-model/read-model.js';
import { writeModel } from '../../src/named-model/write-model.js';
import { modelsWorkspace } from './models-workspace.js';

const ORDER = [
    '# the order of a purchase',
    'description: Purchase order',
    'schema: |',
    '  {',
    '    // who buys',
    '    "type": "object"',
    '  }',
    '',
].join('\n');

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

afterEach(async () => {
    await workspace.dispose();
});

describe('a model on disk', () => {
    it('is read by its name, in whichever folder holds it', async () => {
        workspace = await modelsWorkspace({ 'models/sales/Order.model.yaml': ORDER });

        expect(await readModel(workspace.root, 'w1', 'Order')).toEqual({
            name: 'Order',
            folder: 'sales',
            description: 'Purchase order',
            schema: '{\n  // who buys\n  "type": "object"\n}\n',
        });
    });

    it('refuses to read one that is not there', async () => {
        workspace = await modelsWorkspace();

        await expect(readModel(workspace.root, 'w1', 'Order')).rejects.toThrow(FileReadError);
    });

    it('gives the schema of every model by its name, and nothing without models', async () => {
        workspace = await modelsWorkspace({
            'models/Order.model.yaml': 'schema: |\n  {"type": "object"}\n',
            'models/sales/Line.model.yaml': 'schema: |\n  {"type": "string"}\n',
            'models/Broken.model.yaml': 'schema: [',
            'models/models.yaml': 'order: []\n',
        });

        // One nobody can read is there, so whoever calls it is not told it is missing.
        expect(await readModelSchemas(workspace.root, 'w1')).toEqual(
            new Map([
                ['Broken', ''],
                ['Line', '{"type": "string"}\n'],
                ['Order', '{"type": "object"}\n'],
            ]),
        );
        expect((await readModelSchemas(workspace.root, 'none')).size).toBe(0);
    });

    it('gives a repeated name the schema of the copy that claims it', async () => {
        workspace = await modelsWorkspace({
            'models/b/Order.model.yaml': 'schema: b\n',
            'models/a/Order.model.yaml': 'schema: a\n',
        });

        expect((await readModelSchemas(workspace.root, 'w1')).get('Order')).toBe('a');
    });

    it('is born with what it is given, as a file a person can read', async () => {
        workspace = await modelsWorkspace();

        await createModel(workspace.root, 'w1', {
            name: 'Order',
            description: 'Purchase order',
            schema: '{\n  "type": "object"\n}',
        });

        expect(await workspace.read('models/Order.model.yaml')).toBe(
            'description: Purchase order\nschema: |-\n  {\n    "type": "object"\n  }\n',
        );
    });

    it('takes a name once in the workspace, whatever the folder and the case', async () => {
        workspace = await modelsWorkspace({ 'models/sales/Order.model.yaml': ORDER });

        await expect(createModel(workspace.root, 'w1', { name: 'order' })).rejects.toThrow(
            NameTakenError,
        );
        await expect(createModel(workspace.root, 'w1', { name: 'a b' })).rejects.toThrow('a b');
    });

    it('refuses the second of two windows that take one name at once', async () => {
        workspace = await modelsWorkspace({});

        const both = await Promise.allSettled([
            createModel(workspace.root, 'w1', { name: 'Order' }),
            createModel(workspace.root, 'w1', { name: 'Order' }),
        ]);

        expect(both.map((each) => each.status).toSorted()).toEqual(['fulfilled', 'rejected']);
        expect(both).toContainEqual({
            status: 'rejected',
            reason: expect.any(NameTakenError) as unknown,
        });
    });

    it('is written over keeping the comments of its file', async () => {
        workspace = await modelsWorkspace({ 'models/Order.model.yaml': ORDER });

        await writeModel(workspace.root, 'w1', 'Order', { schema: '{"type": "array"}\n' });

        expect(await workspace.read('models/Order.model.yaml')).toBe(
            '# the order of a purchase\ndescription: Purchase order\nschema: |\n  {"type": "array"}\n',
        );

        await writeModel(workspace.root, 'w1', 'Order', { description: '' });

        expect(await workspace.read('models/Order.model.yaml')).not.toContain('description');
    });

    it('is not written over a file nobody can read', async () => {
        workspace = await modelsWorkspace({ 'models/Order.model.yaml': 'schema: [' });

        await expect(writeModel(workspace.root, 'w1', 'Order', { schema: '{}' })).rejects.toThrow(
            FileReadError,
        );
        expect(await workspace.read('models/Order.model.yaml')).toBe('schema: [');
    });

    it('is deleted with its place in the order, and what calls it is left as it was', async () => {
        const item = 'kind: request\nbodySchema: \'{"$ref": "Order"}\'\n';

        workspace = await modelsWorkspace({
            'models/sales/Order.model.yaml': ORDER,
            'models/sales/folder.yaml': 'name: Sales\norder:\n  - Order.model.yaml\n',
            'collections/shop/create.yaml': item,
        });

        await deleteComponent(workspace.root, 'w1', { kind: 'model', name: 'Order' });

        await expect(workspace.read('models/sales/Order.model.yaml')).rejects.toThrow('ENOENT');
        expect(await workspace.read('models/sales/folder.yaml')).toBe('name: Sales\norder: []\n');
        expect(await workspace.read('collections/shop/create.yaml')).toBe(item);
        await expect(
            deleteComponent(workspace.root, 'w1', { kind: 'model', name: 'Order' }),
        ).rejects.toThrow(FileReadError);
    });
});
