import { modelFileName, responseFileName } from '@mandor/schema';

import { docsSpace } from '../doc/docs-space.js';
import { modelsSpace } from '../named-model/models-space.js';
import { type ImportedTree, importedTree } from './imported-tree.js';

/** What a workspace files in folders, as one import writes it. */
export type ImportedTrees = { docs: ImportedTree; models: ImportedTree; responses: ImportedTree };

export function importedTrees(root: string, workspaceId: string): ImportedTrees {
    return {
        docs: importedTree(docsSpace(root, workspaceId), (name) => name),
        models: importedTree(modelsSpace(root, workspaceId), modelFileName),
        // Filed with the models, under file names of their own.
        responses: importedTree(modelsSpace(root, workspaceId), responseFileName),
    };
}
