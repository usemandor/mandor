// The mark `mark-shared` puts on an example of the tree that calls a shared response.

import { writeFile } from 'node:fs/promises';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    readCollectionsOf,
    readCollectionTree,
} from '../../src/collection/read-collection-tree.js';
import { modelsWorkspace } from '../named-model/models-workspace.js';
import { RESPONSES } from '../named-response/shop-responses.js';

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

beforeEach(async () => {
    workspace = await modelsWorkspace(RESPONSES);
});

afterEach(() => workspace.dispose());

describe('a shared response in the tree', () => {
    it('wears the status its response says, and one nobody has wears none', async () => {
        const whole = await readCollectionTree(workspace.root, 'w1');
        const part = await readCollectionsOf(workspace.root, 'w1', () => true);
        const listed = JSON.stringify(whole.nodes);

        expect(listed).toContain('{"key":"NotFound","name":"NotFound","shared":true,"mark":"404"}');
        expect(listed).toContain('{"key":"Gone","name":"Gone","shared":true}');
        expect(part.nodes).toEqual(whole.nodes);
    });

    it('leaves a request that has no examples as it is listed, beside those that call one', async () => {
        const plain = 'kind: request\nname: Plain\nmethod: GET\nurl: /plain\n';

        await writeFile(workspace.at('collections/shop/plain.yaml'), plain);

        const { nodes } = await readCollectionTree(workspace.root, 'w1');
        const items = nodes.flatMap((node) => (node.kind === 'item' ? [] : node.children));
        const listed = items.find(({ name }) => name === 'Plain');

        expect(listed).toBeDefined();
        expect(listed).not.toHaveProperty('examples');
    });
});
