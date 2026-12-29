import { childPath } from '@mandor/schema';

import { fileExists } from '../disk/file-exists.js';
import { folderOfTreeFile, treeFileAt } from '../tree/tree-path.js';
import { type Component, componentFileName } from './component.js';
import { ModelMissingError } from './model-missing-error.js';
import { modelsSpace } from './models-space.js';

/** The file a model or a response has now, and where its folder is. One not there is refused. */
export async function standingComponent(root: string, workspaceId: string, component: Component) {
    const space = modelsSpace(root, workspaceId);
    const fileName = componentFileName(component);
    const folder = folderOfTreeFile(space, fileName);
    const file = treeFileAt(space, childPath(folder, fileName));

    if (!(await fileExists(file))) {
        throw new ModelMissingError(file, component.name, component.kind);
    }

    return { space, folder, file, fileName };
}
