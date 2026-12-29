// The mark `mark-shared` puts on an example of the tree that calls a shared response.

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
});
