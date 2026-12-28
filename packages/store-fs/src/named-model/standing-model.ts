import { childPath, modelFileName } from '@mandor/schema';

import { fileExists } from '../disk/file-exists.js';
import { folderOfTreeFile, treeFileAt } from '../tree/tree-path.js';
import { ModelMissingError } from './model-missing-error.js';
import { modelsSpace } from './models-space.js';

/** The file a model has now, and where its folder is. A model that is not there is refused. */
export async function standingModel(root: string, workspaceId: string, name: string) {
    const space = modelsSpace(root, workspaceId);
    const fileName = modelFileName(name);
    const folder = folderOfTreeFile(space, fileName);
    const file = treeFileAt(space, childPath(folder, fileName));

    if (!(await fileExists(file))) {
        throw new ModelMissingError(file, name);
    }

    return { space, folder, file, fileName };
}
