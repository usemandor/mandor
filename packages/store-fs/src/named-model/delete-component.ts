import { rm } from 'node:fs/promises';

import { childPath } from '@mandor/schema';

import { isMissing } from '../disk/is-missing.js';
import { takeFromTreeLevel } from '../tree/tree-order.js';
import { folderOfTreeFile, treeFileAt } from '../tree/tree-path.js';
import { type Component, componentFileName } from './component.js';
import { ModelMissingError } from './model-missing-error.js';
import { modelsSpace } from './models-space.js';

/**
 * Removes one model or shared response. What calls it is left as it was, and is told it is
 * missing. `folder` says which file goes when two hold the name.
 */
export async function deleteComponent(
    root: string,
    workspaceId: string,
    component: Component,
    folder?: string,
): Promise<void> {
    const space = modelsSpace(root, workspaceId);
    const fileName = componentFileName(component);
    const holder = folder ?? folderOfTreeFile(space, fileName);
    const path = treeFileAt(space, childPath(holder, fileName));

    try {
        await rm(path);
    } catch (error) {
        throw isMissing(error)
            ? new ModelMissingError(path, component.name, component.kind)
            : error;
    }

    await takeFromTreeLevel(space, holder, fileName);
}
