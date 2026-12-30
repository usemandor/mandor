import type { ModelNode } from '@mandor/schema';
import { bridge, createFiledTree, cutPath, isCopy } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import { loadModels } from './load-models.js';

/**
 * The models of the lateral: folders and schemas, moved, pinned and deleted as any filed tree. A
 * folder is pinned by its id and a model by the name of its file; a copy shares the name of
 * another file, so it is not pinned.
 */
export const modelTree = createFiledTree<ModelNode>({
    area: 'models',
    store: modelsStore,
    pinKey: (node) => (isCopy(node) ? null : cutPath(node.path).key),
    read: loadModels,
    disk: () => bridge.model,
    folder: (path, title) => ({ kind: 'folder', path, title, children: [] }),
});
