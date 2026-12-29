import { writeFile } from 'node:fs/promises';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { NameTakenError } from '../../src/collection/name-taken-error.js';
import { FileReadError } from '../../src/disk/file-read-error.js';
import { modelUses } from '../../src/named-model/model-uses.js';
import { renameComponent } from '../../src/named-model/rename-component.js';
import { modelsWorkspace } from './models-workspace.js';
import { FILES, REQUEST } from './shop-files.js';

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

beforeEach(async () => {
    workspace = await modelsWorkspace(FILES);
});

afterEach(async () => {
    await workspace.dispose();
});

describe('renaming a model', () => {
    it('renames every call in one go, keeping comments and format', async () => {
        await renameComponent(workspace.root, 'w1', { kind: 'model', name: 'Order' }, 'Purchase');

        expect(await workspace.read('collections/shop/create.yaml')).toBe(
            REQUEST.replaceAll('"$ref": "Order"', '"$ref": "Purchase"').replace(
                `body: '{"$ref": "Purchase"}'`,
                `body: '{"$ref": "Order"}'`,
            ),
        );
        expect(await workspace.read('models/Cart.model.yaml')).toBe(
            '# a cart\nschema: |\n  {"items": {"$ref": "Purchase"}}\n',
        );
        expect(await workspace.read('models/Purchase.model.yaml')).toBe(
            'schema: |\n  {"properties": {"parent": {"$ref": "Purchase"}}}\n',
        );
        expect(await workspace.read('connections/chat.yaml')).toContain('"Purchase"');
        expect(await workspace.read('models/models.yaml')).toBe(
            'order:\n  - Purchase.model.yaml\n  - Cart.model.yaml\n',
        );
        await expect(workspace.read('models/Order.model.yaml')).rejects.toThrow('ENOENT');
        expect(await modelUses(workspace.root, 'w1', 'Order')).toEqual([]);
    });

    it('renames one written by hand that no order lists, and leaves the order alone', async () => {
        const loose = 'schema: \'{"type": "object"}\'\n';

        await workspace.dispose();
        workspace = await modelsWorkspace({ 'models/Loose.model.yaml': loose });
        await renameComponent(workspace.root, 'w1', { kind: 'model', name: 'Loose' }, 'Tidy');

        expect(await workspace.read('models/Tidy.model.yaml')).toBe(loose);
        await expect(workspace.read('models/models.yaml')).rejects.toThrow('ENOENT');
    });

    it('changes only the case of a name, and does nothing for the same one', async () => {
        await renameComponent(workspace.root, 'w1', { kind: 'model', name: 'Order' }, 'Order');
        await renameComponent(workspace.root, 'w1', { kind: 'model', name: 'Order' }, 'ORDER');

        expect(await workspace.read('models/Cart.model.yaml')).toContain('"ORDER"');
        expect(await workspace.read('models/models.yaml')).toContain('- ORDER.model.yaml');
    });

    it('touches nothing when the new name is taken or wrong, or the model is not there', async () => {
        const { root } = workspace;

        await expect(
            renameComponent(root, 'w1', { kind: 'model', name: 'Order' }, 'cart'),
        ).rejects.toThrow(NameTakenError);
        await expect(
            renameComponent(root, 'w1', { kind: 'model', name: 'Order' }, 'a b'),
        ).rejects.toThrow('a b');
        await expect(
            renameComponent(root, 'w1', { kind: 'model', name: 'Nobody' }, 'Purchase'),
        ).rejects.toThrow(FileReadError);
        expect(await workspace.read('collections/shop/create.yaml')).toBe(REQUEST);
    });

    it('answers how many uses it changed and the scripts left to review', async () => {
        const { root } = workspace;
        const script =
            'kind: request\nname: Check\nscripts:\n  onResponse:\n' +
            '    source: |\n      mandor.response.to.have.jsonSchema({ $ref: "Order" });\n';

        await writeFile(workspace.at('collections/shop/check.yaml'), script);

        const answer = await renameComponent(
            root,
            'w1',
            { kind: 'model', name: 'Order' },
            'Purchase',
        );

        expect(answer).toEqual({
            renamed: 9,
            review: [
                {
                    entity: { area: 'collections', workspaceId: 'w1', path: 'shop/check' },
                    name: 'Check',
                    at: ['/scripts/onResponse/source'],
                    rewritten: false,
                },
            ],
        });
        expect(await workspace.read('collections/shop/check.yaml')).toBe(script);
        await expect(
            renameComponent(root, 'w1', { kind: 'model', name: 'Cart' }, 'Cart'),
        ).resolves.toEqual({
            renamed: 0,
            review: [],
        });
    });
});
